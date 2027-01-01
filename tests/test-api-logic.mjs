import assert from "node:assert/strict";
import {
  extractBearerToken,
  generateApiKey,
  hasScope,
  normalizeScopes,
  sha256Hex,
  stableJsonStringify,
} from "../lib/api/scopes.ts";

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

test("generateApiKey produces csp_live_ key, short prefix, and matching SHA-256 hash", () => {
  const k1 = generateApiKey();
  const k2 = generateApiKey();
  assert.match(k1.rawKey, /^csp_live_[A-Za-z0-9_-]{30,}$/);
  assert.notEqual(k1.rawKey, k2.rawKey);
  assert.equal(k1.keyHash, sha256Hex(k1.rawKey));
  assert.ok(k1.keyPrefix.startsWith("csp_live_"));
  assert.ok(k1.keyPrefix.length < k1.rawKey.length);
});

test("extractBearerToken accepts only valid Bearer csp_live_ tokens", () => {
  const k = generateApiKey();
  assert.equal(extractBearerToken(`Bearer ${k.rawKey}`), k.rawKey);
  assert.equal(extractBearerToken(`bearer ${k.rawKey}`), null);
  assert.equal(extractBearerToken("Bearer wrong_prefix_12345678901234567890"), null);
  assert.equal(extractBearerToken(null), null);
});

test("hasScope enforces exact, write-implies-read, and admin:* wildcard rules", () => {
  assert.equal(hasScope(["notes:read"], "notes:read"), true);
  assert.equal(hasScope(["notes:read"], "notes:write"), false);
  assert.equal(hasScope(["notes:write"], "notes:read"), true);
  assert.equal(hasScope(["notes:write"], "chapters:write"), false);
  assert.equal(hasScope(["analytics:read"], "analytics:read"), true);
  assert.equal(hasScope(["analytics:read"], "notes:read"), false);
  assert.equal(hasScope(["updates:write"], "updates:read"), true);
  assert.equal(hasScope(["updates:read"], "updates:write"), false);
  assert.equal(hasScope(["formats:write"], "formats:read"), true);
  assert.equal(hasScope(["submissions:write"], "submissions:read"), true);
  assert.equal(hasScope(["submissions:read"], "submissions:write"), false);
  assert.equal(hasScope(["reports:write"], "reports:read"), true);
  assert.equal(hasScope(["contributors:write"], "contributors:read"), true);
  assert.equal(hasScope(["roles:write"], "admin:*"), false);
  assert.equal(hasScope(["courses:read"], "courses:read"), true);
  assert.equal(hasScope(["admin:*"], "quiz_questions:write"), true);
  assert.equal(hasScope(["admin:*"], "analytics:read"), true);
});

test("normalizeScopes strips unknown scopes and deduplicates", () => {
  assert.deepEqual(normalizeScopes(["notes:read", "bogus:all", " notes:read ", "chapters:write"]), [
    "notes:read",
    "chapters:write",
  ]);
});

test("stableJsonStringify hashes reordered keys identically for Idempotency-Key conflict check", () => {
  const a = stableJsonStringify({ b: 2, a: 1, nested: { y: true, x: "ok" } });
  const b = stableJsonStringify({ nested: { x: "ok", y: true }, a: 1, b: 2 });
  assert.equal(a, b);
  assert.equal(sha256Hex(a), sha256Hex(b));
});

console.log(`\nAll ${passed} API security & idempotency tests passed!`);
