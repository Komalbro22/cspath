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

  // Attempts (1 valid published, 1 unpublished, 1 wrong course)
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

  // 7. Direct writes to student_papers, student_groups, student_elective_slots MUST be blocked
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

  const failed = results.filter((r) => !r.pass);
  console.log(`\nSummary: ${results.length - failed.length}/${results.length} passed.`);
  if (failed.length > 0) process.exitCode = 1;
} finally {
  // Delete temp users first (cascades student_papers, student_groups, student_elective_slots)
  if (userA) await admin.auth.admin.deleteUser(userA.id);
  if (userB) await admin.auth.admin.deleteUser(userB.id);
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
