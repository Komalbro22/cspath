import assert from "node:assert/strict";
import {
  FRESHNESS_STATUSES,
  MAX_UPDATE_NOTES,
  UPDATE_NOTE_TYPES,
  getFreshnessBadgeMeta,
  isFreshnessStatus,
  isHttpsUrl,
  isUpdateNoteType,
  normalizeAttemptLabel,
  normalizeCoverageNote,
  parseStoredUpdateNotes,
  validateSingleUpdateNote,
  validateUpdateNotesArray,
} from "../lib/lectureNotes.ts";
import {
  AUDIT_HTML_TRUNCATE_LIMIT,
  computeFieldDiff,
  formatAuditActorLabel,
  isSensitiveAuditKey,
  redactSensitiveFields,
  snapshotForCreate,
  summarizeAuditChanges,
} from "../lib/audit.ts";
import { API_SCOPES, hasScope } from "../lib/api/scopes.ts";

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`  PASS: ${name}`);
}

console.log("Running lecture notes, audit trail & scope tests...");

test("freshness status enum validation", () => {
  for (const s of FRESHNESS_STATUSES) assert.equal(isFreshnessStatus(s), true);
  assert.equal(isFreshnessStatus("stale"), false);
  assert.equal(isFreshnessStatus(""), false);
  assert.equal(isFreshnessStatus(null), false);
});

test("update note type enum validation", () => {
  for (const t of UPDATE_NOTE_TYPES) assert.equal(isUpdateNoteType(t), true);
  assert.equal(isUpdateNoteType("deleted"), false);
  assert.equal(isUpdateNoteType(undefined), false);
});

test("HTTPS-only URL validation for update note sources", () => {
  assert.equal(isHttpsUrl("https://www.icsi.edu/media/supplement.pdf"), true);
  assert.equal(isHttpsUrl("http://www.icsi.edu/insecure.pdf"), false);
  assert.equal(isHttpsUrl("javascript:alert(1)"), false);
  assert.equal(isHttpsUrl("not-a-url"), false);
});

test("validateSingleUpdateNote accepts valid note & rejects bad inputs", () => {
  const ok = validateSingleUpdateNote({
    type: "provision_removed",
    title: "Old Section 185 limit removed",
    detail: "Amended by Companies (Amendment) Act — use updated rule.",
    effective_from: "Dec 2026 attempt",
    source_name: "ICSI Supplement Dec 2026",
    source_url: "https://www.icsi.edu/supplement.pdf",
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.note.type, "provision_removed");

  const badType = validateSingleUpdateNote({
    type: "invalid_type",
    title: "Title",
    detail: "Detail text here",
  });
  assert.equal(badType.ok, false);
  assert.ok(badType.errors.type);

  const badUrl = validateSingleUpdateNote({
    type: "caution",
    title: "Check supplement",
    detail: "Verify amendment date",
    source_url: "http://insecure.example.com",
  });
  assert.equal(badUrl.ok, false);
  assert.ok(badUrl.errors.source_url);

  const missingDetail = validateSingleUpdateNote({
    type: "not_covered",
    title: "Numericals",
    detail: "",
  });
  assert.equal(missingDetail.ok, false);
  assert.ok(missingDetail.errors.detail);
});

test("validateUpdateNotesArray enforces max 20 notes", () => {
  const validNote = {
    type: "point_changed",
    title: "Rule update",
    detail: "Updated threshold for Dec 2026.",
  };
  const twenty = Array.from({ length: MAX_UPDATE_NOTES }, () => validNote);
  assert.equal(validateUpdateNotesArray(twenty).ok, true);

  const twentyOne = Array.from({ length: MAX_UPDATE_NOTES + 1 }, () => validNote);
  const res = validateUpdateNotesArray(twentyOne);
  assert.equal(res.ok, false);
  assert.ok(res.errors.update_notes);
});

test("parseStoredUpdateNotes ignores malformed entries without throwing", () => {
  const parsed = parseStoredUpdateNotes([
    { type: "caution", title: "Good note", detail: "Keep this one." },
    { type: "bad", title: "Skip", detail: "Ignore" },
    null,
  ]);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].title, "Good note");
  assert.deepEqual(parseStoredUpdateNotes("not-array"), []);
});

test("freshness badge metadata labels match spec", () => {
  assert.equal(getFreshnessBadgeMeta("latest", "Dec 2026").label, "✓ Latest — Dec 2026");
  assert.equal(getFreshnessBadgeMeta("mostly_latest").label, "Mostly latest — read update notes");
  assert.equal(
    getFreshnessBadgeMeta("outdated_points").label,
    "⚠ Some points changed — read update notes before watching"
  );
  assert.equal(getFreshnessBadgeMeta("unknown").label, "Freshness not checked");
  assert.equal(getFreshnessBadgeMeta(null).label, "Freshness not checked");
});

test("coverage note and attempt label normalization", () => {
  assert.equal(normalizeCoverageNote("  Short   revision\nonly  "), "Short revision only");
  assert.equal(normalizeAttemptLabel("   "), null);
  assert.equal(normalizeAttemptLabel("  Dec 2026  "), "Dec 2026");
});

test("audit diff computes old->new and skips unchanged/timestamps/secrets", () => {
  const diff = computeFieldDiff(
    {
      title: "Old Lecture",
      freshness_status: "unknown",
      faculty: "Prof A",
      updated_at: "2027-01-01",
      raw_key: "csp_live_secret1",
      password: "oldpassword",
    },
    {
      title: "New Lecture",
      freshness_status: "outdated_points",
      faculty: "Prof A",
      updated_at: "2027-01-02",
      raw_key: "csp_live_secret2",
      password: "newpassword",
    }
  );
  assert.deepEqual(diff, {
    title: { old: "Old Lecture", new: "New Lecture" },
    freshness_status: { old: "unknown", new: "outdated_points" },
  });
});

test("audit HTML truncation limits long HTML to 500 chars + length marker", () => {
  const longHtml = `<p>${"a".repeat(800)}</p>`;
  const snap = snapshotForCreate({
    title: "Note",
    body_html: longHtml,
    api_key: "csp_live_should_never_be_logged",
    api_key_name: "Muse AI (Full Content + Mod)",
  });
  assert.equal("api_key" in snap, false);
  assert.equal(snap.api_key_name, "Muse AI (Full Content + Mod)");
  assert.ok(String(snap.body_html).length < longHtml.length);
  assert.ok(String(snap.body_html).startsWith(longHtml.slice(0, AUDIT_HTML_TRUNCATE_LIMIT)));
  assert.ok(String(snap.body_html).includes(`[truncated, ${longHtml.length} chars]`));
});

test("secret key detector blocks sensitive keys & allows safe display names", () => {
  assert.equal(isSensitiveAuditKey("raw_key"), true);
  assert.equal(isSensitiveAuditKey("key_hash"), true);
  assert.equal(isSensitiveAuditKey("access_token"), true);
  assert.equal(isSensitiveAuditKey("email_body"), true);
  assert.equal(isSensitiveAuditKey("password"), true);
  assert.equal(isSensitiveAuditKey("api_key_name"), false);
  assert.equal(isSensitiveAuditKey("api_key_id"), false);
  assert.equal(isSensitiveAuditKey("key_prefix"), false);

  const safe = redactSensitiveFields({
    title: "Ok",
    authorization: "Bearer secret",
    cookie: "sb-token",
  });
  assert.deepEqual(safe, { title: "Ok" });
});

test("audit actor formatting & change summary", () => {
  assert.equal(
    formatAuditActorLabel({ actor_type: "api_key", api_key_name: "Muse AI (Full Content + Mod)" }),
    "🤖 Muse AI (Full Content + Mod)"
  );
  assert.equal(
    formatAuditActorLabel({
      actor_type: "admin",
      actor_name: "Komal",
      actor_email: "admin@example.com",
    }),
    "Komal (admin@example.com)"
  );
  assert.equal(
    summarizeAuditChanges("update", {
      freshness_status: { old: "unknown", new: "latest" },
      attempt_label: { old: null, new: "Dec 2026" },
    }),
    "freshness_status, attempt_label"
  );
});

test("new API scopes exist & enforce strict least privilege", () => {
  assert.ok(API_SCOPES.includes("lectures:freshness"));
  assert.ok(API_SCOPES.includes("lectures:update_notes"));
  assert.ok(API_SCOPES.includes("audit:read"));

  assert.equal(hasScope(["lectures:write"], "lectures:freshness"), false);
  assert.equal(hasScope(["lectures:write"], "lectures:update_notes"), false);
  assert.equal(hasScope(["lectures:write"], "audit:read"), false);
  assert.equal(hasScope(["lectures:freshness"], "lectures:freshness"), true);
  assert.equal(hasScope(["lectures:update_notes"], "lectures:update_notes"), true);
  assert.equal(hasScope(["audit:read"], "audit:read"), true);
  assert.equal(hasScope(["admin:*"], "audit:read"), true);
  assert.equal(hasScope(["admin:*"], "lectures:freshness"), true);
  assert.equal(hasScope(["admin:*"], "lectures:update_notes"), true);
});

console.log(`All ${passed} tests passed.`);
