/**
 * Automated Phase 2 + Phase 3 RLS & Security Verification Script
 *
 * Usage (PowerShell):
 *   $env:SUPABASE_SECRET_KEY = "sb_secret_..."
 *   node tests/verify-rls.mjs
 *
 * NOTE: Never hardcode or commit the secret key!
 * Creates isolated temp users & temp course/slot/papers/attempt, tests every RLS rule
 * including direct-write blocks and ON DELETE RESTRICT on selected electives,
 * and cleans everything up in a finally block.
 */

import { createClient } from "@supabase/supabase-js";
import fs from "node:fs";
import path from "node:path";

const envPath = path.resolve(".env.local");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) {
      process.env[m[1]] = m[2].trim();
    }
  }
}

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const PUB_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const SECRET_KEY = process.env.SUPABASE_SECRET_KEY;

if (!URL || !PUB_KEY || !SECRET_KEY) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, or SUPABASE_SECRET_KEY."
  );
  process.exit(1);
}

const admin = createClient(URL, SECRET_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const stamp = Date.now();
const studentAEmail = `rls-test-a-${stamp}@example.com`;
const studentBEmail = `rls-test-b-${stamp}@example.com`;
const password = `RlsTest!${stamp}Aa`;

const results = [];
function assert(name, pass, detail = "") {
  results.push({ name, pass, detail });
  console.log(`${pass ? "PASS" : "FAIL"} — ${name}${detail ? ` (${detail})` : ""}`);
}

let userA = null;
let userB = null;
let userC = null;
let tempCourseId = null;
let otherCourseId = null;

try {
  // 1. Create temp students
  const { data: createdA, error: errA } = await admin.auth.admin.createUser({
    email: studentAEmail,
    password,
    email_confirm: true,
    user_metadata: { full_name: "RLS Test A", role: "admin" },
  });
  if (errA) throw errA;
  userA = createdA.user;

  const { data: createdB, error: errB } = await admin.auth.admin.createUser({
    email: studentBEmail,
    password,
    email_confirm: true,
    user_metadata: { full_name: "RLS Test B" },
  });
  if (errB) throw errB;
  userB = createdB.user;

  const clientA = createClient(URL, PUB_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { error: signErrA } = await clientA.auth.signInWithPassword({
    email: studentAEmail,
    password,
  });
  if (signErrA) throw signErrA;

  const anonClient = createClient(URL, PUB_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // 2. Role spoofing & self-escalation checks
  const { data: ownProfileA } = await clientA
    .from("profiles")
    .select("id, role")
    .eq("id", userA.id)
    .single();
  assert(
    "Signup trigger ignores user_metadata.role spoofing",
    ownProfileA?.role === "student",
    `role=${ownProfileA?.role}`
  );

  const { error: roleErr } = await clientA
    .from("profiles")
    .update({ role: "admin" })
    .eq("id", userA.id);
  const { data: afterRoleAttempt } = await admin
    .from("profiles")
    .select("role")
    .eq("id", userA.id)
    .single();
  assert(
    "Student cannot escalate own role to admin",
    Boolean(roleErr) && afterRoleAttempt?.role === "student",
    roleErr ? `blocked: ${roleErr.code ?? roleErr.message}` : `role=${afterRoleAttempt?.role}`
  );

  // 3. Direct updates to profiles.course_id & attempt_id are BLOCKED
  const { error: directCourseErr } = await clientA
    .from("profiles")
    .update({ course_id: null })
    .eq("id", userA.id);
  assert(
    "Student cannot directly update profiles.course_id",
    Boolean(directCourseErr),
    directCourseErr ? `blocked: ${directCourseErr.code}` : "ALLOWED!"
  );

  const { error: directAttemptErr } = await clientA
    .from("profiles")
    .update({ attempt_id: null })
    .eq("id", userA.id);
  assert(
    "Student cannot directly update profiles.attempt_id",
    Boolean(directAttemptErr),
    directAttemptErr ? `blocked: ${directAttemptErr.code}` : "ALLOWED!"
  );

  // 4. Student A cannot read or update Student B's profile
  const { data: otherProfile } = await clientA
    .from("profiles")
    .select("*")
    .eq("id", userB.id);
  assert(
    "Student A cannot read Student B's profile",
    Array.isArray(otherProfile) && otherProfile.length === 0,
    `rows=${otherProfile?.length}`
  );

  const { data: updatedOther } = await clientA
    .from("profiles")
    .update({ full_name: "Hacked" })
    .eq("id", userB.id)
    .select();
  assert(
    "Student A cannot update Student B's profile",
    !updatedOther || updatedOther.length === 0,
    `rows=${updatedOther?.length ?? 0}`
  );

  // 5. Student cannot INSERT into courses or elective_slots
  const { error: insCourseErr } = await clientA.from("courses").insert({
    slug: `hack-${stamp}`,
    name: "Hack Course",
    short_name: "Hack",
    stage_label: "Test",
    published: true,
  });
  assert(
    "Student cannot INSERT into courses",
    Boolean(insCourseErr),
    insCourseErr ? `blocked: ${insCourseErr.code}` : "ALLOWED!"
  );

  // 6. Setup isolated temp courses + slot + compulsory + electives + attempts
  const { data: tempCourse, error: tcErr } = await admin
    .from("courses")
    .insert({
      slug: `rls-course-${stamp}`,
      name: "RLS Test Course",
      short_name: "RLST",
      stage_label: "Test",
      published: true,
    })
    .select()
    .single();
  if (tcErr) throw tcErr;
  tempCourseId = tempCourse.id;

  const { data: otherCourse, error: ocErr } = await admin
    .from("courses")
    .insert({
      slug: `rls-other-${stamp}`,
      name: "RLS Other Course",
      short_name: "RLSO",
      stage_label: "Test",
      published: true,
    })
    .select()
    .single();
  if (ocErr) throw ocErr;
  otherCourseId = otherCourse.id;

  const { data: slot1, error: sErr } = await admin
    .from("elective_slots")
    .insert({
      course_id: tempCourseId,
      group_number: 1,
      paper_number: 4,
      label: "Elective 1",
    })
    .select()
    .single();
  if (sErr) throw sErr;

  // Insert compulsory (code should auto-generate as "1") and two electives (passing wrong group=2 to confirm slot overrides!)
  const { data: compPaper, error: cpErr } = await admin
    .from("papers")
    .insert({
      course_id: tempCourseId,
      group_number: 1,
      paper_number: 1,
      paper_type: "compulsory",
      slug: `comp-1-${stamp}`,
      title: "Test Compulsory 1",
      published: true,
    })
    .select()
    .single();
  if (cpErr) throw cpErr;

  const { data: opt1, error: o1Err } = await admin
    .from("papers")
    .insert({
      course_id: tempCourseId,
      group_number: 2, // intentionally wrong — trigger MUST inherit 1 from slot!
      paper_number: 9, // intentionally wrong — trigger MUST inherit 4 from slot!
      paper_type: "elective",
      slot_id: slot1.id,
      option_number: 1,
      slug: `elec-4-1-${stamp}`,
      title: "Test Elective 4.1",
      published: true,
    })
    .select()
    .single();
  if (o1Err) throw o1Err;

  const { data: opt2, error: o2Err } = await admin
    .from("papers")
    .insert({
      course_id: tempCourseId,
      group_number: 1,
      paper_number: 4,
      paper_type: "elective",
      slot_id: slot1.id,
      option_number: 2,
      slug: `elec-4-2-${stamp}`,
      title: "Test Elective 4.2",
      published: true,
    })
    .select()
    .single();
  if (o2Err) throw o2Err;

  const { data: unpubOpt, error: uoErr } = await admin
    .from("papers")
    .insert({
      course_id: tempCourseId,
      group_number: 1,
      paper_number: 4,
      paper_type: "elective",
      slot_id: slot1.id,
      option_number: 3,
      slug: `elec-4-3-${stamp}`,
      title: "Test Elective 4.3 Draft",
      published: false,
    })
    .select()
    .single();
  if (uoErr) throw uoErr;

  assert(
    "Compulsory paper code auto-generates without P prefix",
    compPaper.code === "1",
    `code=${compPaper.code}`
  );
  assert(
    "Elective inherits group/paper from slot and generates 4.1 code",
    opt1.group_number === 1 && opt1.paper_number === 4 && opt1.code === "4.1",
    `group=${opt1.group_number}, paper=${opt1.paper_number}, code=${opt1.code}`
  );

  // Attempts (1 valid published future, 1 past published, 1 unpublished, 1 wrong course)
  const { data: validAttempt } = await admin
    .from("attempts")
    .insert({
      course_id: tempCourseId,
      label: `Valid ${stamp}`,
      exam_start_date: "2027-06-01",
      published: true,
    })
    .select()
    .single();
  const { data: pastAttempt } = await admin
    .from("attempts")
    .insert({
      course_id: tempCourseId,
      label: `Past ${stamp}`,
      exam_start_date: "2020-01-01",
      published: true,
    })
    .select()
    .single();
  const { data: draftAttempt } = await admin
    .from("attempts")
    .insert({
      course_id: tempCourseId,
      label: `Draft ${stamp}`,
      exam_start_date: "2027-06-01",
      published: false,
    })
    .select()
    .single();
  const { data: otherAttempt } = await admin
    .from("attempts")
    .insert({
      course_id: otherCourseId,
      label: `Other ${stamp}`,
      exam_start_date: "2027-06-01",
      published: true,
    })
    .select()
    .single();

  // 7. Course readiness check: BEFORE any published chapter exists, RPC MUST reject
  const { error: rpcNoChaptersErr } = await clientA.rpc("save_student_subjects", {
    p_full_name: "Test A",
    p_course_id: tempCourseId,
    p_groups: [1],
    p_attempt_id: validAttempt.id,
    p_daily_hours: 3,
    p_compulsory_removals: [],
    p_elective_choices: [{ slot_id: slot1.id, paper_id: opt1.id, reason: null }],
  });
  assert(
    "RPC rejects course with no published chapters (Coming soon)",
    Boolean(rpcNoChaptersErr),
    rpcNoChaptersErr ? `blocked: ${rpcNoChaptersErr.message}` : "ALLOWED!"
  );

  // Add a published chapter so tempCourse meets readiness requirements
  await admin.from("chapters").insert({
    paper_id: compPaper.id,
    slug: `rls-ch-1-${stamp}`,
    title: "RLS Test Chapter 1",
    effort_hours: 4,
    weightage: 10,
    sort_order: 1,
    published: true,
  });

  // 7b. Past exam attempt MUST be rejected
  const { error: rpcPastAttemptErr } = await clientA.rpc("save_student_subjects", {
    p_full_name: "Test A",
    p_course_id: tempCourseId,
    p_groups: [1],
    p_attempt_id: pastAttempt.id,
    p_daily_hours: 3,
    p_compulsory_removals: [],
    p_elective_choices: [{ slot_id: slot1.id, paper_id: opt1.id, reason: null }],
  });
  assert(
    "RPC blocks past exam attempt",
    Boolean(rpcPastAttemptErr),
    rpcPastAttemptErr ? `blocked: ${rpcPastAttemptErr.message}` : "ALLOWED!"
  );

  // 8. Direct writes to student_papers, student_groups, student_elective_slots MUST be blocked
  const { error: directSpErr } = await clientA
    .from("student_papers")
    .insert({ user_id: userA.id, paper_id: compPaper.id });
  assert(
    "Direct INSERT into student_papers is blocked",
    Boolean(directSpErr),
    directSpErr ? `blocked: ${directSpErr.code}` : "ALLOWED!"
  );

  const { error: directSgErr } = await clientA
    .from("student_groups")
    .insert({ user_id: userA.id, group_number: 1 });
  assert(
    "Direct INSERT into student_groups is blocked",
    Boolean(directSgErr),
    directSgErr ? `blocked: ${directSgErr.code}` : "ALLOWED!"
  );

  const { error: directSesErr } = await clientA
    .from("student_elective_slots")
    .insert({
      user_id: userA.id,
      slot_id: slot1.id,
      status: "selected",
      selected_paper_id: opt1.id,
    });
  assert(
    "Direct INSERT into student_elective_slots is blocked",
    Boolean(directSesErr),
    directSesErr ? `blocked: ${directSesErr.code}` : "ALLOWED!"
  );

  // 8. RPC validation checks (all must reject bad input)
  const { error: rpcDraftAttemptErr } = await clientA.rpc("save_student_subjects", {
    p_full_name: "Test A",
    p_course_id: tempCourseId,
    p_groups: [1],
    p_attempt_id: draftAttempt.id,
    p_daily_hours: 3,
    p_compulsory_removals: [],
    p_elective_choices: [{ slot_id: slot1.id, paper_id: opt1.id, reason: null }],
  });
  assert(
    "RPC blocks unpublished exam attempt",
    Boolean(rpcDraftAttemptErr),
    rpcDraftAttemptErr ? `blocked: ${rpcDraftAttemptErr.message}` : "ALLOWED!"
  );

  const { error: rpcWrongCourseAttemptErr } = await clientA.rpc("save_student_subjects", {
    p_full_name: "Test A",
    p_course_id: tempCourseId,
    p_groups: [1],
    p_attempt_id: otherAttempt.id,
    p_daily_hours: 3,
    p_compulsory_removals: [],
    p_elective_choices: [{ slot_id: slot1.id, paper_id: opt1.id, reason: null }],
  });
  assert(
    "RPC blocks exam attempt from another course",
    Boolean(rpcWrongCourseAttemptErr),
    rpcWrongCourseAttemptErr ? `blocked: ${rpcWrongCourseAttemptErr.message}` : "ALLOWED!"
  );

  const { error: rpcUnpubOptErr } = await clientA.rpc("save_student_subjects", {
    p_full_name: "Test A",
    p_course_id: tempCourseId,
    p_groups: [1],
    p_attempt_id: validAttempt.id,
    p_daily_hours: 3,
    p_compulsory_removals: [],
    p_elective_choices: [{ slot_id: slot1.id, paper_id: unpubOpt.id, reason: null }],
  });
  assert(
    "RPC blocks unpublished elective option",
    Boolean(rpcUnpubOptErr),
    rpcUnpubOptErr ? `blocked: ${rpcUnpubOptErr.message}` : "ALLOWED!"
  );

  const { error: rpcTwoElectivesErr } = await clientA.rpc("save_student_subjects", {
    p_full_name: "Test A",
    p_course_id: tempCourseId,
    p_groups: [1],
    p_attempt_id: validAttempt.id,
    p_daily_hours: 3,
    p_compulsory_removals: [],
    p_elective_choices: [
      { slot_id: slot1.id, paper_id: opt1.id, reason: null },
      { slot_id: slot1.id, paper_id: opt2.id, reason: null },
    ],
  });
  assert(
    "RPC blocks two elective choices in same slot/group",
    Boolean(rpcTwoElectivesErr),
    rpcTwoElectivesErr ? `blocked: ${rpcTwoElectivesErr.message}` : "ALLOWED!"
  );

  // 9. Valid RPC save succeeds
  const { error: rpcValidErr } = await clientA.rpc("save_student_subjects", {
    p_full_name: "Test A",
    p_course_id: tempCourseId,
    p_groups: [1],
    p_attempt_id: validAttempt.id,
    p_daily_hours: 4,
    p_compulsory_removals: [],
    p_elective_choices: [{ slot_id: slot1.id, paper_id: opt1.id, reason: null }],
  });
  assert(
    "Valid save_student_subjects RPC succeeds",
    !rpcValidErr,
    rpcValidErr ? rpcValidErr.message : "saved atomically"
  );

  // 10. Deleting a SELECTED elective paper MUST be blocked by ON DELETE RESTRICT!
  const { error: deleteSelectedErr } = await admin
    .from("papers")
    .delete()
    .eq("id", opt1.id);
  assert(
    "Deleting a selected elective paper is blocked (ON DELETE RESTRICT)",
    Boolean(deleteSelectedErr) && deleteSelectedErr.code === "23503",
    deleteSelectedErr ? `blocked: ${deleteSelectedErr.code}` : "DELETED!"
  );

  // 11. Unpublishing a chosen elective keeps student data & surfaces notice RPC
  await admin.from("papers").update({ published: false }).eq("id", opt1.id);
  const { data: noticeSlots } = await clientA.rpc("get_my_unpublished_elective_slots");
  assert(
    "Unpublishing chosen elective surfaces notice while keeping data",
    Array.isArray(noticeSlots) && noticeSlots.length === 1 && noticeSlots[0].slot_id === slot1.id,
    `notices=${noticeSlots?.length}`
  );
  await admin.from("papers").update({ published: true }).eq("id", opt1.id);

  // 12. Switching elective keeps previous option row with status='removed' (never deleted!)
  await clientA.rpc("save_student_subjects", {
    p_full_name: "Test A",
    p_course_id: tempCourseId,
    p_groups: [1],
    p_attempt_id: validAttempt.id,
    p_daily_hours: 4,
    p_compulsory_removals: [{ paper_id: compPaper.id, reason: "exempted" }],
    p_elective_choices: [{ slot_id: slot1.id, paper_id: opt2.id, reason: null }],
  });
  const { data: savedRows } = await clientA
    .from("student_papers")
    .select("paper_id, status, removed_reason")
    .eq("user_id", userA.id);
  const opt1Row = savedRows?.find((r) => r.paper_id === opt1.id);
  const opt2Row = savedRows?.find((r) => r.paper_id === opt2.id);
  const compRow = savedRows?.find((r) => r.paper_id === compPaper.id);
  assert(
    "Switching elective & removing compulsory preserves all rows with reasons",
    opt1Row?.status === "removed" &&
      opt2Row?.status === "active" &&
      compRow?.status === "removed" &&
      compRow?.removed_reason === "exempted",
    `opt1=${opt1Row?.status}, opt2=${opt2Row?.status}, comp=${compRow?.status}:${compRow?.removed_reason}`
  );

  // 13. Anon cannot read unpublished papers
  const { data: anonUnpub } = await anonClient
    .from("papers")
    .select("id")
    .eq("published", false);
  assert(
    "Anon cannot read unpublished papers",
    Array.isArray(anonUnpub) && anonUnpub.length === 0,
    `rows=${anonUnpub?.length}`
  );

  // 14. Student B cannot read Student A's student_groups or student_elective_slots
  const clientB = createClient(URL, PUB_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  await clientB.auth.signInWithPassword({ email: studentBEmail, password });
  const { data: otherGroups } = await clientB
    .from("student_groups")
    .select("*")
    .eq("user_id", userA.id);
  const { data: otherSlots } = await clientB
    .from("student_elective_slots")
    .select("*")
    .eq("user_id", userA.id);
  assert(
    "Student B cannot read Student A's groups or elective slots",
    (otherGroups?.length ?? -1) === 0 && (otherSlots?.length ?? -1) === 0,
    `groups=${otherGroups?.length}, slots=${otherSlots?.length}`
  );

  // ============================================================
  // PART 1 ADMIN, USERS, ANALYTICS, BLOCKING & AUDIT LOG TESTS
  // ============================================================
  const { error: directBlockErr } = await clientA
    .from("profiles")
    .update({ is_blocked: false })
    .eq("id", userA.id);
  assert(
    "Student cannot directly update profiles.is_blocked",
    Boolean(directBlockErr),
    directBlockErr ? `blocked: ${directBlockErr.code}` : "ALLOWED!"
  );

  const { error: directLastActiveErr } = await clientA
    .from("profiles")
    .update({ last_active_at: new Date().toISOString() })
    .eq("id", userA.id);
  assert(
    "Student cannot directly update profiles.last_active_at",
    Boolean(directLastActiveErr),
    directLastActiveErr ? `blocked: ${directLastActiveErr.code}` : "ALLOWED!"
  );

  const adminRpcChecks = [
    ["admin_dashboard_counts", () => clientA.rpc("admin_dashboard_counts")],
    ["admin_list_users", () => clientA.rpc("admin_list_users")],
    ["admin_get_user_detail", () => clientA.rpc("admin_get_user_detail", { p_user_id: userB.id })],
    ["admin_set_user_blocked", () => clientA.rpc("admin_set_user_blocked", { p_user_id: userB.id, p_blocked: true, p_reason: "hack" })],
    ["admin_get_analytics", () => clientA.rpc("admin_get_analytics")],
    ["admin_list_logs", () => clientA.rpc("admin_list_logs")],
  ];
  for (const [rpcName, call] of adminRpcChecks) {
    const { error: rpcErr } = await call();
    assert(
      `Student cannot call ${rpcName}`,
      Boolean(rpcErr),
      rpcErr ? `blocked: ${rpcErr.code ?? rpcErr.message}` : "ALLOWED!"
    );
  }

  const { data: studentLogs, error: readLogsErr } = await clientA
    .from("admin_logs")
    .select("*");
  assert(
    "Student cannot read admin_logs",
    Boolean(readLogsErr) || (Array.isArray(studentLogs) && studentLogs.length === 0),
    readLogsErr ? `blocked: ${readLogsErr.code}` : `rows=${studentLogs?.length}`
  );

  const { error: insertLogErr } = await clientA
    .from("admin_logs")
    .insert({ action: "fake", target_type: "test", summary: "spoof" });
  assert(
    "Student cannot insert into admin_logs",
    Boolean(insertLogErr),
    insertLogErr ? `blocked: ${insertLogErr.code}` : "ALLOWED!"
  );

  // Promote Student B temporarily to admin to test admin RPCs, blocking & log survival on user deletion
  await admin.from("profiles").update({ role: "admin" }).eq("id", userB.id);

  const { error: blockErr } = await clientB.rpc("admin_set_user_blocked", {
    p_user_id: userA.id,
    p_blocked: true,
    p_reason: "RLS test block",
  });
  assert(
    "Admin can block a student via admin_set_user_blocked",
    !blockErr,
    blockErr ? blockErr.message : "blocked"
  );

  const { error: blockedSaveErr } = await clientA.rpc("save_student_subjects", {
    p_full_name: "Test A",
    p_course_id: tempCourseId,
    p_groups: [1],
    p_attempt_id: validAttempt.id,
    p_daily_hours: 4,
    p_compulsory_removals: [],
    p_elective_choices: [{ slot_id: slot1.id, paper_id: opt2.id, reason: null }],
  });
  assert(
    "Blocked student cannot call save_student_subjects",
    Boolean(blockedSaveErr),
    blockedSaveErr ? `blocked: ${blockedSaveErr.message}` : "ALLOWED!"
  );

  const { error: blockAdminErr } = await clientB.rpc("admin_set_user_blocked", {
    p_user_id: userB.id,
    p_blocked: true,
    p_reason: "self",
  });
  assert(
    "Admin cannot block an admin account",
    Boolean(blockAdminErr),
    blockAdminErr ? `blocked: ${blockAdminErr.message}` : "ALLOWED!"
  );

  const { error: unblockErr } = await clientB.rpc("admin_set_user_blocked", {
    p_user_id: userA.id,
    p_blocked: false,
    p_reason: "",
  });
  assert(
    "Admin can unblock a student",
    !unblockErr,
    unblockErr ? unblockErr.message : "unblocked"
  );

  const { data: analyticsData } = await clientB.rpc("admin_get_analytics");
  const analyticsJson = JSON.stringify(analyticsData ?? {});
  assert(
    "Analytics RPC returns aggregate data without student emails",
    Boolean(analyticsData) && !analyticsJson.includes(studentAEmail) && !analyticsJson.includes(studentBEmail),
    analyticsData ? "no emails present" : "missing data"
  );

  const { data: preDeleteLogs } = await admin
    .from("admin_logs")
    .select("id, admin_id, admin_label, action")
    .eq("admin_id", userB.id);
  const logIdsToClean = (preDeleteLogs ?? []).map((l) => l.id);
  assert(
    "Admin block & unblock actions recorded in admin_logs",
    logIdsToClean.length >= 2,
    `entries=${logIdsToClean.length}`
  );

  // Deleting the admin user MUST preserve their admin_logs entries (admin_id -> NULL, label kept!)
  await admin.auth.admin.deleteUser(userB.id);
  const deletedAdminId = userB.id;
  userB = null; // already deleted

  const { data: survivingLogs } = await admin
    .from("admin_logs")
    .select("id, admin_id, admin_label")
    .in("id", logIdsToClean.length > 0 ? logIdsToClean : ["00000000-0000-0000-0000-000000000000"]);
  assert(
    "Deleting an admin user does NOT erase admin_logs",
    Array.isArray(survivingLogs) &&
      survivingLogs.length === logIdsToClean.length &&
      survivingLogs.every((l) => l.admin_id === null && Boolean(l.admin_label)),
    `survived=${survivingLogs?.length ?? 0}/${logIdsToClean.length} (former=${deletedAdminId.slice(0, 6)})`
  );

  // Clean up test log entries created during this script
  if (logIdsToClean.length > 0) {
    await admin.from("admin_logs").delete().in("id", logIdsToClean);
  }

  // ============================================================
  // PART 2: SUBMISSIONS, PRIVATE STORAGE (RULES 1-3, 5) & REPORTS (RULE 4)
  // ============================================================
  // Re-create temp admin (Student C) to verify Part 2 admin RPCs & restore lock
  const studentCEmail = `rls-test-c-${stamp}@example.com`;
  const { data: createdC, error: errC } = await admin.auth.admin.createUser({
    email: studentCEmail,
    password,
    email_confirm: true,
    user_metadata: { full_name: "RLS Test C" },
  });
  if (errC) throw errC;
  userC = createdC.user;
  const clientC = createClient(URL, PUB_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  await clientC.auth.signInWithPassword({ email: studentCEmail, password });

  // Student cannot call any Part 2 admin RPCs
  const part2AdminRpcs = [
    ["admin_list_submissions", () => clientA.rpc("admin_list_submissions")],
    ["admin_review_submission", () => clientA.rpc("admin_review_submission", { p_submission_id: "00000000-0000-0000-0000-000000000000", p_decision: "approve" })],
    ["admin_list_reports", () => clientA.rpc("admin_list_reports")],
    ["admin_resolve_report", () => clientA.rpc("admin_resolve_report", { p_report_id: "00000000-0000-0000-0000-000000000000", p_resolution: "keep" })],
    ["admin_list_orphan_submission_files", () => clientA.rpc("admin_list_orphan_submission_files")],
    ["admin_log_cleanup", () => clientA.rpc("admin_log_cleanup", { p_deleted_count: 1 })],
    ["admin_storage_usage", () => clientA.rpc("admin_storage_usage")],
    ["admin_create_pdf_submission", () => clientA.rpc("admin_create_pdf_submission", { p_chapter_id: "00000000-0000-0000-0000-000000000000", p_title: "Hack PDF", p_file_path: `${userA.id}/${crypto.randomUUID()}.pdf` })],
  ];
  for (const [rpcName, call] of part2AdminRpcs) {
    const { error: rpcErr } = await call();
    assert(
      `Student cannot call ${rpcName}`,
      Boolean(rpcErr),
      rpcErr ? `blocked: ${rpcErr.code ?? rpcErr.message}` : "ALLOWED!"
    );
  }

  // Get published chapter & add a published note + lecture for report tests
  const { data: pubChapter } = await admin
    .from("chapters")
    .select("id")
    .eq("paper_id", compPaper.id)
    .single();

  const { data: testNote } = await admin
    .from("notes")
    .insert({
      chapter_id: pubChapter.id,
      title: `RLS Note ${stamp}`,
      source_url: "https://example.com/note.pdf",
      author: "Tester",
      published: true,
    })
    .select()
    .single();

  // Rule 2: create_submission rejects nonexistent PDF path
  const fakeUuid = crypto.randomUUID();
  const { error: missingFileErr } = await clientA.rpc("create_submission", {
    p_chapter_id: pubChapter.id,
    p_kind: "pdf",
    p_title: "Missing File Test",
    p_file_path: `${userA.id}/${fakeUuid}.pdf`,
    p_ownership_confirmed: true,
  });
  assert(
    "Rule 2: create_submission rejects nonexistent Storage file",
    Boolean(missingFileErr),
    missingFileErr ? `blocked: ${missingFileErr.message}` : "ALLOWED!"
  );

  // Upload a real tiny PDF into Student A's folder
  const minimalPdf = new Blob(["%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n"], {
    type: "application/pdf",
  });
  const linkedPdfPath = `${userA.id}/${crypto.randomUUID()}.pdf`;
  const { error: upErr } = await clientA.storage
    .from("submission-files")
    .upload(linkedPdfPath, minimalPdf, { contentType: "application/pdf", upsert: false });
  assert("Student A can upload valid PDF to own folder", !upErr, upErr ? upErr.message : linkedPdfPath);

  // Student C cannot read Student A's pending PDF
  const { data: stolenDownload, error: stealErr } = await clientC.storage
    .from("submission-files")
    .download(linkedPdfPath);
  assert(
    "Student cannot download another student's pending PDF",
    Boolean(stealErr) || !stolenDownload,
    stealErr ? `blocked: ${stealErr.message}` : "DOWNLOADED!"
  );

  // Rule 2: Student C cannot link Student A's file path to a submission
  const { error: hijackErr } = await clientC.rpc("create_submission", {
    p_chapter_id: pubChapter.id,
    p_kind: "pdf",
    p_title: "Hijack File Test",
    p_file_path: linkedPdfPath,
    p_ownership_confirmed: true,
  });
  assert(
    "Rule 2: create_submission rejects another user's Storage file",
    Boolean(hijackErr),
    hijackErr ? `blocked: ${hijackErr.message}` : "ALLOWED!"
  );

  // Student A creates valid PDF submission (server reads size & MIME from storage.objects!)
  const { data: subId, error: subErr } = await clientA.rpc("create_submission", {
    p_chapter_id: pubChapter.id,
    p_kind: "pdf",
    p_title: `My Test PDF ${stamp}`,
    p_file_path: linkedPdfPath,
    p_original_filename: "test.pdf",
    p_ownership_confirmed: true,
  });
  assert("Valid PDF submission succeeds using server-read size/type", !subErr && Boolean(subId), subErr ? subErr.message : subId);

  const { data: storedSub } = await admin
    .from("submissions")
    .select("file_size_bytes")
    .eq("id", subId)
    .single();
  assert(
    "Rule 2: stored file_size_bytes matches real uploaded PDF size",
    storedSub?.file_size_bytes === minimalPdf.size,
    `stored=${storedSub?.file_size_bytes}, actual=${minimalPdf.size}`
  );

  // Rule 1: Student A cannot overwrite, reuse path, or delete a file linked to a submission
  const { error: overwriteErr } = await clientA.storage
    .from("submission-files")
    .upload(linkedPdfPath, minimalPdf, { contentType: "application/pdf", upsert: true });
  assert(
    "Rule 1: Student cannot overwrite a submitted PDF (upsert blocked)",
    Boolean(overwriteErr),
    overwriteErr ? `blocked: ${overwriteErr.message}` : "OVERWRITTEN!"
  );

  const { error: reuseErr } = await clientA.rpc("create_submission", {
    p_chapter_id: pubChapter.id,
    p_kind: "pdf",
    p_title: "Reuse Path Test",
    p_file_path: linkedPdfPath,
    p_ownership_confirmed: true,
  });
  assert(
    "Rule 1: Never reuse a linked file path",
    Boolean(reuseErr),
    reuseErr ? `blocked: ${reuseErr.message}` : "REUSED!"
  );

  await clientA.storage.from("submission-files").remove([linkedPdfPath]);
  const { data: stillExists } = await admin.storage
    .from("submission-files")
    .list(userA.id);
  const linkedFileName = linkedPdfPath.split("/")[1];
  assert(
    "Rule 1: Student cannot delete a file linked to a submission",
    Boolean(stillExists?.some((f) => f.name === linkedFileName)),
    `present=${Boolean(stillExists?.some((f) => f.name === linkedFileName))}`
  );

  // Rule 3: Upload limit — Student C cannot upload more than 5 unlinked orphan PDFs
  const orphanPaths = [];
  let sixthUploadBlocked = false;
  for (let i = 0; i < 6; i++) {
    const p = `${userC.id}/${crypto.randomUUID()}.pdf`;
    const { error: oErr } = await clientC.storage
      .from("submission-files")
      .upload(p, minimalPdf, { contentType: "application/pdf", upsert: false });
    if (i < 5 && !oErr) orphanPaths.push(p);
    if (i === 5 && oErr) sixthUploadBlocked = true;
  }
  assert(
    "Rule 3: Storage INSERT blocks 6th unlinked orphan upload",
    orphanPaths.length === 5 && sixthUploadBlocked,
    `uploaded=${orphanPaths.length}, 6thBlocked=${sixthUploadBlocked}`
  );
  if (orphanPaths.length > 0) {
    await admin.storage.from("submission-files").remove(orphanPaths);
  }

  // Rule 4: Copyright reports — require details, auto-hide, restore locks auto-hide, max 3/day
  const { error: shortRepErr } = await clientA.rpc("create_report", {
    p_item_type: "note",
    p_item_id: testNote.id,
    p_kind: "copyright",
    p_details: "short",
  });
  assert(
    "Rule 4: Copyright report rejects details under 10 chars",
    Boolean(shortRepErr),
    shortRepErr ? `blocked: ${shortRepErr.message}` : "ALLOWED!"
  );

  const { data: rep1Id, error: rep1Err } = await clientA.rpc("create_report", {
    p_item_type: "note",
    p_item_id: testNote.id,
    p_kind: "copyright",
    p_details: "This PDF appears copied from another published textbook.",
  });
  const { data: anonHiddenCheck } = await anonClient
    .from("notes")
    .select("id")
    .eq("id", testNote.id);
  assert(
    "Rule 4: First copyright report auto-hides item from public/anon",
    !rep1Err && Boolean(rep1Id) && (anonHiddenCheck?.length ?? -1) === 0,
    `anonRows=${anonHiddenCheck?.length}`
  );

  // Promote Student C temporarily to admin, restore the note ('keep')
  await admin.from("profiles").update({ role: "admin" }).eq("id", userC.id);
  await clientC.rpc("admin_resolve_report", {
    p_report_id: rep1Id,
    p_resolution: "keep",
    p_note: "Verified original permitted link",
  });
  const { data: anonRestoredCheck } = await anonClient
    .from("notes")
    .select("id")
    .eq("id", testNote.id);
  assert(
    "Rule 4: Admin keep restores visibility",
    anonRestoredCheck?.length === 1,
    `anonRows=${anonRestoredCheck?.length}`
  );

  // New copyright report from Student A MUST NOT auto-hide the restored item again!
  const { error: rep2Err } = await clientA.rpc("create_report", {
    p_item_type: "note",
    p_item_id: testNote.id,
    p_kind: "copyright",
    p_details: "Reporting again to verify restored item stays visible.",
  });
  const { data: anonStillVisible } = await anonClient
    .from("notes")
    .select("id")
    .eq("id", testNote.id);
  assert(
    "Rule 4: Repeat copyright report does NOT auto-hide restored item",
    !rep2Err && anonStillVisible?.length === 1,
    `anonRows=${anonStillVisible?.length}`
  );

  // Max 3 copyright reports per user per day (Student A already has 2 today -> 3rd ok, 4th blocked!)
  const { data: note2 } = await admin
    .from("notes")
    .insert({ chapter_id: pubChapter.id, title: `RLS Note 2 ${stamp}`, source_url: "https://example.com/n2.pdf", published: true })
    .select()
    .single();
  const { data: note3 } = await admin
    .from("notes")
    .insert({ chapter_id: pubChapter.id, title: `RLS Note 3 ${stamp}`, source_url: "https://example.com/n3.pdf", published: true })
    .select()
    .single();
  const { error: rep3Err } = await clientA.rpc("create_report", {
    p_item_type: "note",
    p_item_id: note2.id,
    p_kind: "copyright",
    p_details: "Third copyright report today for daily limit test.",
  });
  const { error: rep4Err } = await clientA.rpc("create_report", {
    p_item_type: "note",
    p_item_id: note3.id,
    p_kind: "copyright",
    p_details: "Fourth copyright report today MUST be rejected.",
  });
  assert(
    "Rule 4: Max 3 copyright reports per user per IST day enforced",
    !rep3Err && Boolean(rep4Err),
    `rep3=${rep3Err?.message ?? "ok"}, rep4=${rep4Err?.message ?? "ALLOWED!"}`
  );

  // Rule 5: Deleting Student A's files + account removes files and keeps admin_logs intact
  const { data: cLogs } = await admin
    .from("admin_logs")
    .select("id")
    .eq("admin_id", userC.id);
  const cLogIds = (cLogs ?? []).map((l) => l.id);

  await admin.storage.from("submission-files").remove([linkedPdfPath]);
  await admin.auth.admin.deleteUser(userC.id);
  const deletedReviewerId = userC.id;
  userC = null;
  const { data: cLogsAfter } = await admin
    .from("admin_logs")
    .select("id, admin_id, admin_label")
    .in("id", cLogIds.length > 0 ? cLogIds : ["00000000-0000-0000-0000-000000000000"]);
  assert(
    "Rule 5: Deleting reviewing admin preserves admin_logs rows",
    cLogIds.length >= 1 && cLogsAfter?.length === cLogIds.length && cLogsAfter.every((l) => l.admin_id === null),
    `survived=${cLogsAfter?.length ?? 0}/${cLogIds.length} (former=${deletedReviewerId.slice(0, 6)})`
  );

  if (cLogIds.length > 0) await admin.from("admin_logs").delete().in("id", cLogIds);
  await admin.from("reports").delete().in("item_id", [testNote.id, note2.id, note3.id]);
  await admin.from("submissions").delete().eq("id", subId);

  // =========================================================================
  // PHASE 8: study_notes, chapter_questions, chapter_formats, slug redirects
  // =========================================================================
  const { data: p8Course } = await admin
    .from("courses")
    .insert({
      slug: `rls-p8-${stamp}`,
      name: "RLS Phase 8 Course",
      short_name: "P8",
      stage_label: "Test",
      summary: "Temp Phase 8 test course",
      published: true,
    })
    .select()
    .single();
  const { data: p8Paper } = await admin
    .from("papers")
    .insert({
      course_id: p8Course.id,
      slug: `paper-p8-${stamp}`,
      group_number: 1,
      paper_number: 1,
      paper_type: "compulsory",
      code: "1",
      title: "Phase 8 Paper",
      published: true,
    })
    .select()
    .single();
  const { data: p8Chapter } = await admin
    .from("chapters")
    .insert({
      paper_id: p8Paper.id,
      slug: `old-slug-${stamp}`,
      title: "Phase 8 Chapter",
      effort_hours: 2,
      weightage: 10,
      published: true,
    })
    .select()
    .single();

  const { data: p8AdminUser, error: p8AdminErr } = await admin.auth.admin.createUser({
    email: `rls-p8-admin-${stamp}@example.com`,
    password,
    email_confirm: true,
    user_metadata: { full_name: "P8 Temp Admin" },
  });
  if (p8AdminErr) throw p8AdminErr;
  userC = p8AdminUser.user;
  await admin.from("profiles").update({ role: "admin" }).eq("id", userC.id);

  const clientP8Admin = createClient(URL, PUB_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  await clientP8Admin.auth.signInWithPassword({
    email: `rls-p8-admin-${stamp}@example.com`,
    password,
  });

  try {
    // 1. Draft rows hidden from anon & student, visible to admin
    const { data: draftNote } = await admin
      .from("study_notes")
      .insert({
        chapter_id: p8Chapter.id,
        title: "Draft Study Note",
        sanitized_html: "<p>Secret draft</p>",
        published: false,
      })
      .select()
      .single();
    const { data: draftQ } = await admin
      .from("chapter_questions")
      .insert({
        chapter_id: p8Chapter.id,
        question_html: "<p>Draft Q</p>",
        answer_html: "<p>Draft A</p>",
        published: false,
      })
      .select()
      .single();
    const { data: draftF } = await admin
      .from("chapter_formats")
      .insert({
        chapter_id: p8Chapter.id,
        title: "Draft Format",
        sanitized_html: "<p>Draft template</p>",
        published: false,
      })
      .select()
      .single();

    const [aSn, sSn, aQ, sQ, aF, sF] = await Promise.all([
      anonClient.from("study_notes").select("id").eq("id", draftNote.id),
      clientA.from("study_notes").select("id").eq("id", draftNote.id),
      anonClient.from("chapter_questions").select("id").eq("id", draftQ.id),
      clientA.from("chapter_questions").select("id").eq("id", draftQ.id),
      anonClient.from("chapter_formats").select("id").eq("id", draftF.id),
      clientA.from("chapter_formats").select("id").eq("id", draftF.id),
    ]);
    assert(
      "Phase 8: Draft study_notes, questions, and formats hidden from anon & students",
      aSn.data?.length === 0 &&
        sSn.data?.length === 0 &&
        aQ.data?.length === 0 &&
        sQ.data?.length === 0 &&
        aF.data?.length === 0 &&
        sF.data?.length === 0,
      `sn=${aSn.data?.length}/${sSn.data?.length}, q=${aQ.data?.length}/${sQ.data?.length}, f=${aF.data?.length}/${sF.data?.length}`
    );

    const { data: admDraftSn } = await clientP8Admin
      .from("study_notes")
      .select("id")
      .eq("id", draftNote.id);
    assert(
      "Phase 8: Admin can read draft study_notes",
      admDraftSn?.length === 1
    );

    // 2. Published rows visible to anon & student
    await admin.from("study_notes").update({ published: true }).eq("id", draftNote.id);
    await admin.from("chapter_questions").update({ published: true }).eq("id", draftQ.id);
    await admin.from("chapter_formats").update({ published: true }).eq("id", draftF.id);

    const [pSn, pQ, pF] = await Promise.all([
      anonClient.from("study_notes").select("id").eq("id", draftNote.id),
      anonClient.from("chapter_questions").select("id").eq("id", draftQ.id),
      anonClient.from("chapter_formats").select("id").eq("id", draftF.id),
    ]);
    assert(
      "Phase 8: Published study_notes, questions, and formats readable by anon",
      pSn.data?.length === 1 && pQ.data?.length === 1 && pF.data?.length === 1
    );

    // 3. Student cannot insert/update/delete any Phase 8 table
    const [insSn, insQ, insF, updSn] = await Promise.all([
      clientA.from("study_notes").insert({
        chapter_id: p8Chapter.id,
        title: "Hacked",
        sanitized_html: "<p>hack</p>",
        published: true,
      }),
      clientA.from("chapter_questions").insert({
        chapter_id: p8Chapter.id,
        question_html: "<p>hack</p>",
        answer_html: "<p>hack</p>",
        published: true,
      }),
      clientA.from("chapter_formats").insert({
        chapter_id: p8Chapter.id,
        title: "Hacked",
        sanitized_html: "<p>hack</p>",
        published: true,
      }),
      clientA.from("study_notes").update({ title: "Tampered" }).eq("id", draftNote.id),
    ]);
    const { data: snCheck } = await admin
      .from("study_notes")
      .select("title")
      .eq("id", draftNote.id)
      .single();
    assert(
      "Phase 8: Student blocked from writing study_notes, questions, formats",
      Boolean(insSn.error) &&
        Boolean(insQ.error) &&
        Boolean(insF.error) &&
        snCheck?.title === "Draft Study Note",
      `updErr=${updSn.error?.code ?? "0-rows"}`
    );

    // 4. Student cannot call admin_update_chapter_slug
    const { error: stuSlugErr } = await clientA.rpc("admin_update_chapter_slug", {
      p_chapter_id: p8Chapter.id,
      p_title: "Hacked Chapter",
      p_new_slug: `hacked-${stamp}`,
      p_effort_hours: 2,
      p_weightage: 10,
    });
    assert(
      "Phase 8: Student blocked from calling admin_update_chapter_slug",
      Boolean(stuSlugErr),
      stuSlugErr?.code ?? stuSlugErr?.message ?? "ALLOWED!"
    );

    // 5. Admin updating published chapter slug records 308 redirect row
    const { data: slugRes, error: admSlugErr } = await clientP8Admin.rpc(
      "admin_update_chapter_slug",
      {
        p_chapter_id: p8Chapter.id,
        p_title: "Phase 8 Chapter Renamed",
        p_new_slug: `new-slug-${stamp}`,
        p_effort_hours: 3,
        p_weightage: 15,
      }
    );
    const { data: redirectCheck } = await anonClient
      .from("chapter_slug_redirects")
      .select("old_slug, chapter_id")
      .eq("paper_id", p8Paper.id)
      .eq("old_slug", `old-slug-${stamp}`)
      .maybeSingle();
    assert(
      "Phase 8: Admin published slug change saves readable 308 redirect",
      !admSlugErr &&
        slugRes?.redirect_saved === true &&
        redirectCheck?.chapter_id === p8Chapter.id,
      `redirectSaved=${slugRes?.redirect_saved}`
    );

    // 6. Direct write to chapter_slug_redirects blocked for student
    const { error: stuRedIns } = await clientA.from("chapter_slug_redirects").insert({
      paper_id: p8Paper.id,
      old_slug: `fake-${stamp}`,
      chapter_id: p8Chapter.id,
    });
    assert(
      "Phase 8: Student blocked from inserting chapter_slug_redirects",
      Boolean(stuRedIns),
      stuRedIns?.code ?? stuRedIns?.message ?? "ALLOWED!"
    );

    // 7. Student blocked from swap_item_order on chapter_questions
    const { error: stuSwapErr } = await clientA.rpc("swap_item_order", {
      p_table: "chapter_questions",
      p_id_a: draftQ.id,
      p_id_b: draftQ.id,
    });
    assert(
      "Phase 8: Student blocked from swap_item_order on chapter_questions",
      Boolean(stuSwapErr),
      stuSwapErr?.code ?? stuSwapErr?.message ?? "ALLOWED!"
    );

    // Clean up admin_logs generated by p8 test
    await admin.from("admin_logs").delete().eq("admin_id", userC.id);
  } finally {
    await admin.from("chapters").delete().eq("id", p8Chapter.id);
    await admin.from("papers").delete().eq("id", p8Paper.id);
    await admin.from("courses").delete().eq("id", p8Course.id);
    await admin.auth.admin.deleteUser(userC.id);
    userC = null;
  }

  const failed = results.filter((r) => !r.pass);
  console.log(`\nSummary: ${results.length - failed.length}/${results.length} passed.`);
  if (failed.length > 0) process.exitCode = 1;
} finally {
  // Delete temp users first (cascades student_papers, student_groups, student_elective_slots, submissions)
  if (userA) await admin.auth.admin.deleteUser(userA.id);
  if (userB) await admin.auth.admin.deleteUser(userB.id);
  if (userC) await admin.auth.admin.deleteUser(userC.id);
  // Then delete temp courses (must delete papers before slots due to ON DELETE RESTRICT)
  if (tempCourseId) {
    await admin.from("papers").delete().eq("course_id", tempCourseId);
    await admin.from("elective_slots").delete().eq("course_id", tempCourseId);
    await admin.from("courses").delete().eq("id", tempCourseId);
  }
  if (otherCourseId) {
    await admin.from("courses").delete().eq("id", otherCourseId);
  }
}
