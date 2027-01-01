import assert from "node:assert/strict";
import {
  canModeratorAccessAdminPath,
  computeAutoRole,
  getBadgeForPoints,
  getDailyLectureSuggestionLimit,
  isAdminAssignableRole,
  isSelfApproval,
  sanitizePlainText,
} from "../lib/contributions.ts";
import { buildYouTubeEmbedUrl, parseYouTubeId } from "../lib/validation.ts";

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

test("parseYouTubeId extracts video ID only and rejects non-YouTube URLs", () => {
  assert.equal(parseYouTubeId("https://www.youtube.com/watch?v=dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(parseYouTubeId("https://youtu.be/dQw4w9WgXcQ?t=42"), "dQw4w9WgXcQ");
  assert.equal(parseYouTubeId("https://m.youtube.com/shorts/dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(parseYouTubeId("https://evil.example.com/watch?v=dQw4w9WgXcQ"), null);
  assert.equal(parseYouTubeId("not-a-url"), null);
});

test("buildYouTubeEmbedUrl always embeds via youtube-nocookie.com", () => {
  const url = buildYouTubeEmbedUrl("dQw4w9WgXcQ");
  assert.ok(url.startsWith("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"));
});

test("sanitizePlainText strips HTML tags and enforces max length", () => {
  assert.equal(sanitizePlainText("<b>Great</b> <script>alert(1)</script> lecture!", 25), "Great alert(1) lecture!");
});

test("getBadgeForPoints matches Bronze 50 / Silver 150 / Gold 400 / Platinum 1000", () => {
  assert.equal(getBadgeForPoints(0).key, "none");
  assert.equal(getBadgeForPoints(49).key, "none");
  assert.equal(getBadgeForPoints(50).key, "bronze");
  assert.equal(getBadgeForPoints(149).key, "bronze");
  assert.equal(getBadgeForPoints(150).key, "silver");
  assert.equal(getBadgeForPoints(399).key, "silver");
  assert.equal(getBadgeForPoints(400).key, "gold");
  assert.equal(getBadgeForPoints(999).key, "gold");
  assert.equal(getBadgeForPoints(1000).key, "platinum");
});

test("getDailyLectureSuggestionLimit gives 5/day normally and 10/day to top_contributor+", () => {
  assert.equal(getDailyLectureSuggestionLimit("student"), 5);
  assert.equal(getDailyLectureSuggestionLimit("contributor"), 5);
  assert.equal(getDailyLectureSuggestionLimit("top_contributor"), 10);
  assert.equal(getDailyLectureSuggestionLimit("moderator"), 10);
  assert.equal(getDailyLectureSuggestionLimit("admin"), 10);
});

test("computeAutoRole follows ladder and NEVER grants moderator or admin", () => {
  assert.equal(computeAutoRole({ currentRole: "student", approvedCount: 0, totalPoints: 0, isMonthlyTop10: false }), "student");
  assert.equal(computeAutoRole({ currentRole: "student", approvedCount: 1, totalPoints: 15, isMonthlyTop10: false }), "contributor");
  assert.equal(computeAutoRole({ currentRole: "contributor", approvedCount: 2, totalPoints: 400, isMonthlyTop10: false }), "top_contributor");
  assert.equal(computeAutoRole({ currentRole: "contributor", approvedCount: 1, totalPoints: 20, isMonthlyTop10: true }), "top_contributor");
  // Never downgrades or touches moderator / admin
  assert.equal(computeAutoRole({ currentRole: "moderator", approvedCount: 0, totalPoints: 9999, isMonthlyTop10: true }), "moderator");
  assert.equal(computeAutoRole({ currentRole: "admin", approvedCount: 0, totalPoints: 9999, isMonthlyTop10: true }), "admin");
});

test("isAdminAssignableRole blocks assigning admin via UI", () => {
  assert.equal(isAdminAssignableRole("student"), true);
  assert.equal(isAdminAssignableRole("contributor"), true);
  assert.equal(isAdminAssignableRole("top_contributor"), true);
  assert.equal(isAdminAssignableRole("moderator"), true);
  assert.equal(isAdminAssignableRole("admin"), false);
  assert.equal(isAdminAssignableRole("superadmin"), false);
});

test("canModeratorAccessAdminPath restricts moderators to submissions and reports only", () => {
  assert.equal(canModeratorAccessAdminPath("/admin/submissions"), true);
  assert.equal(canModeratorAccessAdminPath("/admin/reports"), true);
  assert.equal(canModeratorAccessAdminPath("/admin"), false);
  assert.equal(canModeratorAccessAdminPath("/admin/users"), false);
  assert.equal(canModeratorAccessAdminPath("/admin/api-keys"), false);
  assert.equal(canModeratorAccessAdminPath("/admin/courses"), false);
  assert.equal(canModeratorAccessAdminPath("/admin/attempts"), false);
  assert.equal(canModeratorAccessAdminPath("/admin/logs"), false);
});

test("isSelfApproval catches matching submitter and reviewer IDs", () => {
  assert.equal(isSelfApproval("u1", "u1"), true);
  assert.equal(isSelfApproval("u1", "u2"), false);
});

console.log(`\nAll ${passed} community contribution logic tests passed!`);
