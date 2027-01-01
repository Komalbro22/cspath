import assert from "node:assert/strict";
import {
  addDaysToDateKey,
  buildTodaysTasks,
  computeNextRevisionDate,
  computeProgressMetrics,
  computeProgressTransition,
  getRevisionDueCounts,
  getTodayISTDateKey,
} from "../lib/progress.ts";

// 1. IST date key rollover (UTC 20:00 on Dec 31 = IST 01:30 on Jan 1 next year)
const utcNight = new Date("2026-12-31T20:00:00Z");
assert.equal(getTodayISTDateKey(utcNight), "2027-01-01");

// 2. Date math across year boundary
assert.equal(addDaysToDateKey("2026-12-31", 1), "2027-01-01");
assert.equal(addDaysToDateKey("2027-01-01", 7), "2027-01-08");
assert.equal(addDaysToDateKey("2027-01-01", 21), "2027-01-22");
assert.equal(addDaysToDateKey("2027-01-01", 30), "2027-01-31");

// 3. Revision intervals +1 / +7 / +21 / +30
assert.equal(computeNextRevisionDate("not_started", "2027-01-01"), null);
assert.equal(computeNextRevisionDate("learning", "2027-01-01"), null);
assert.equal(computeNextRevisionDate("done", "2027-01-01"), "2027-01-02");
assert.equal(computeNextRevisionDate("revised_once", "2027-01-01"), "2027-01-08");
assert.equal(computeNextRevisionDate("revised_twice", "2027-01-01"), "2027-01-22");
assert.equal(computeNextRevisionDate("revised_thrice", "2027-01-01"), "2027-01-31");

// 4. Transition state machine preserves first_completed_at and resets cleanly on not_started
const now = new Date("2027-01-01T06:00:00Z"); // 2027-01-01 IST
const tDone = computeProgressTransition("done", null, now);
assert.equal(tDone.status, "done");
assert.equal(tDone.next_revision_due_at, "2027-01-02");
assert.equal(tDone.first_completed_at, now.toISOString());
assert.equal(tDone.revision_count, 0);

const later = new Date("2027-01-02T06:00:00Z");
const tRev1 = computeProgressTransition("revised_once", tDone, later);
assert.equal(tRev1.first_completed_at, now.toISOString());
assert.equal(tRev1.next_revision_due_at, "2027-01-09");
assert.equal(tRev1.revision_count, 1);

const tRev3Again = computeProgressTransition(
  "revised_thrice",
  { ...tRev1, status: "revised_thrice", revision_count: 3 },
  later
);
assert.equal(tRev3Again.revision_count, 4);
assert.equal(tRev3Again.next_revision_due_at, "2027-02-01");

const tReset = computeProgressTransition("not_started", tRev1, later);
assert.equal(tReset.first_completed_at, null);
assert.equal(tReset.next_revision_due_at, null);
assert.equal(tReset.revision_count, 0);

// 5. Effort-weighted progress metrics & remaining effort hours decreasing
const chapters = [
  { id: "c1", paper_id: "p1", title: "Ch 1", slug: "ch-1", effort_hours: 6, sort_order: 1, paperCode: "1", paperSlug: "p1", paperTitle: "Paper 1", courseSlug: "pro" },
  { id: "c2", paper_id: "p1", title: "Ch 2", slug: "ch-2", effort_hours: 2, sort_order: 2, paperCode: "1", paperSlug: "p1", paperTitle: "Paper 1", courseSlug: "pro" },
  { id: "c3", paper_id: "p1", title: "Ch 3", slug: "ch-3", effort_hours: 2, sort_order: 3, paperCode: "1", paperSlug: "p1", paperTitle: "Paper 1", courseSlug: "pro" },
];
const pMap = new Map([
  ["c1", { status: "revised_once", first_completed_at: "x", last_revised_at: "y", next_revision_due_at: "2026-12-30", revision_count: 1 }],
  ["c2", { status: "learning", first_completed_at: null, last_revised_at: null, next_revision_due_at: null, revision_count: 0 }],
]);

const metrics = computeProgressMetrics(chapters, pMap);
assert.equal(metrics.totalEffortHours, 10);
assert.equal(metrics.completedEffortHours, 6);
assert.equal(metrics.remainingEffortHours, 4);
assert.equal(metrics.firstReadPct, 60); // effort-weighted (6/10), NOT chapter count (1/3 = 33%)!
assert.equal(metrics.revisedPct, 60);
assert.equal(metrics.byPaper.p1.remainingHours, 4);

// 6. Today's tasks prioritization: overdue > due today > learning > not_started
const tasks = buildTodaysTasks(chapters, pMap, "2027-01-01", 5);
assert.deepEqual(
  tasks.map((t) => [t.chapterId, t.kind]),
  [
    ["c1", "overdue_revision"],
    ["c2", "learning"],
    ["c3", "next_chapter"],
  ]
);

// 7. Revision due counts (overdue vs due today vs future vs non-completed)
const dueMap = new Map([
  ["a", { status: "done", first_completed_at: "x", last_revised_at: null, next_revision_due_at: "2026-12-30", revision_count: 0 }], // overdue
  ["b", { status: "revised_once", first_completed_at: "x", last_revised_at: "y", next_revision_due_at: "2027-01-01", revision_count: 1 }], // due today
  ["c", { status: "revised_twice", first_completed_at: "x", last_revised_at: "y", next_revision_due_at: "2027-01-10", revision_count: 2 }], // future
  ["d", { status: "learning", first_completed_at: null, last_revised_at: null, next_revision_due_at: "2026-12-20", revision_count: 0 }], // ignored (learning)
]);
assert.deepEqual(getRevisionDueCounts(dueMap, "2027-01-01"), {
  overdue: 1,
  dueToday: 1,
  total: 2,
});

console.log("All progress & spaced-revision unit tests passed (7/7 groups).");
