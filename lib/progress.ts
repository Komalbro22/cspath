/**
 * Pure chapter progress & spaced-revision schedule helpers.
 * Safe to import from Server Components, Client Components, Server Actions, and Node unit tests.
 */

export const PROGRESS_STATUSES = [
  "not_started",
  "learning",
  "done",
  "revised_once",
  "revised_twice",
  "revised_thrice",
] as const;

export type ChapterProgressStatus = (typeof PROGRESS_STATUSES)[number];

export const PROGRESS_LABELS: Record<ChapterProgressStatus, string> = {
  not_started: "Not started",
  learning: "Learning",
  done: "Done (1st read)",
  revised_once: "Revised 1×",
  revised_twice: "Revised 2×",
  revised_thrice: "Revised 3×",
};

/**
 * Spaced revision schedule intervals (in days, India Standard Time):
 * - First reading done -> revise in +1 day
 * - Revised 1x         -> revise in +7 days
 * - Revised 2x         -> revise in +21 days
 * - Revised 3x         -> revise in +30 days
 */
export const REVISION_INTERVAL_DAYS: Partial<Record<ChapterProgressStatus, number>> = {
  done: 1,
  revised_once: 7,
  revised_twice: 21,
  revised_thrice: 30,
};

export const COMPLETED_STATUSES: ReadonlySet<ChapterProgressStatus> = new Set([
  "done",
  "revised_once",
  "revised_twice",
  "revised_thrice",
]);

export const REVISED_STATUSES: ReadonlySet<ChapterProgressStatus> = new Set([
  "revised_once",
  "revised_twice",
  "revised_thrice",
]);

export const NEXT_REVISION_STATUS: Partial<Record<ChapterProgressStatus, ChapterProgressStatus>> = {
  not_started: "done",
  learning: "done",
  done: "revised_once",
  revised_once: "revised_twice",
  revised_twice: "revised_thrice",
  revised_thrice: "revised_thrice",
};

export interface ProgressSnapshot {
  status: ChapterProgressStatus;
  first_completed_at: string | null;
  last_revised_at: string | null;
  next_revision_due_at: string | null;
  revision_count: number;
}

export interface ProgressTransition {
  status: ChapterProgressStatus;
  first_completed_at: string | null;
  last_revised_at: string | null;
  next_revision_due_at: string | null;
  revision_count: number;
}

/** Returns today's calendar date in Asia/Kolkata as "YYYY-MM-DD". */
export function getTodayISTDateKey(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const y = parts.find((p) => p.type === "year")?.value ?? "1970";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

/** Adds whole calendar days to a "YYYY-MM-DD" date key cleanly (DST-safe UTC math). */
export function addDaysToDateKey(dateKey: string, days: number): string {
  const m = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) throw new Error(`Invalid date key: ${dateKey}`);
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  dt.setUTCDate(dt.getUTCDate() + days);
  const y = dt.getUTCFullYear();
  const mo = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const da = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${mo}-${da}`;
}

/** Computes next revision due date ("YYYY-MM-DD" IST) for a status, or null if not yet completed. */
export function computeNextRevisionDate(
  status: ChapterProgressStatus,
  todayIST: string
): string | null {
  const interval = REVISION_INTERVAL_DAYS[status];
  if (typeof interval !== "number") return null;
  return addDaysToDateKey(todayIST, interval);
}

/** Computes the exact DB fields to save when a student changes a chapter's status. */
export function computeProgressTransition(
  nextStatus: ChapterProgressStatus,
  existing: ProgressSnapshot | null,
  now: Date = new Date()
): ProgressTransition {
  const isoNow = now.toISOString();
  const todayIST = getTodayISTDateKey(now);

  if (nextStatus === "not_started") {
    return {
      status: "not_started",
      first_completed_at: null,
      last_revised_at: null,
      next_revision_due_at: null,
      revision_count: 0,
    };
  }

  if (nextStatus === "learning") {
    return {
      status: "learning",
      first_completed_at: existing?.first_completed_at ?? null,
      last_revised_at: existing?.last_revised_at ?? null,
      next_revision_due_at: null,
      revision_count: existing?.revision_count ?? 0,
    };
  }

  if (nextStatus === "done") {
    return {
      status: "done",
      first_completed_at: existing?.first_completed_at ?? isoNow,
      last_revised_at: existing?.last_revised_at ?? null,
      next_revision_due_at: computeNextRevisionDate("done", todayIST),
      revision_count: existing?.revision_count ?? 0,
    };
  }

  // revised_once / revised_twice / revised_thrice
  const minCount =
    nextStatus === "revised_once" ? 1 : nextStatus === "revised_twice" ? 2 : 3;
  const nextCount = Math.max(
    minCount,
    (existing?.revision_count ?? 0) + (existing?.status === nextStatus ? 1 : 0)
  );

  return {
    status: nextStatus,
    first_completed_at: existing?.first_completed_at ?? isoNow,
    last_revised_at: isoNow,
    next_revision_due_at: computeNextRevisionDate(nextStatus, todayIST),
    revision_count: nextCount,
  };
}

export interface ProgressChapterInput {
  id: string;
  paper_id: string;
  title: string;
  slug: string;
  effort_hours: number;
  sort_order: number;
  paperCode: string;
  paperSlug: string;
  paperTitle: string;
  courseSlug: string;
}

export interface PaperProgressSummary {
  paperId: string;
  totalHours: number;
  completedHours: number;
  remainingHours: number;
  revisedHours: number;
  firstReadPct: number;
  revisedPct: number;
  completedCount: number;
  totalChapters: number;
}

export interface OverallProgressMetrics {
  totalEffortHours: number;
  completedEffortHours: number;
  remainingEffortHours: number;
  revisedEffortHours: number;
  firstReadPct: number;
  revisedPct: number;
  completedCount: number;
  totalChapters: number;
  statusCounts: Record<ChapterProgressStatus, number>;
  byPaper: Record<string, PaperProgressSummary>;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * Effort-weighted progress calculations (overall + per paper).
 * Remaining effort hours power the dynamic dashboard daily target.
 */
export function computeProgressMetrics(
  chapters: ProgressChapterInput[],
  progressByChapterId: Map<string, ProgressSnapshot>
): OverallProgressMetrics {
  const statusCounts: Record<ChapterProgressStatus, number> = {
    not_started: 0,
    learning: 0,
    done: 0,
    revised_once: 0,
    revised_twice: 0,
    revised_thrice: 0,
  };

  const paperAcc = new Map<
    string,
    {
      totalHours: number;
      completedHours: number;
      revisedHours: number;
      completedCount: number;
      totalChapters: number;
    }
  >();

  let totalEffortHours = 0;
  let completedEffortHours = 0;
  let revisedEffortHours = 0;
  let completedCount = 0;

  for (const ch of chapters) {
    const hrs = Math.max(0, Number(ch.effort_hours) || 0);
    const prog = progressByChapterId.get(ch.id);
    const status: ChapterProgressStatus = prog?.status ?? "not_started";

    statusCounts[status] += 1;
    totalEffortHours += hrs;

    const p = paperAcc.get(ch.paper_id) ?? {
      totalHours: 0,
      completedHours: 0,
      revisedHours: 0,
      completedCount: 0,
      totalChapters: 0,
    };
    p.totalHours += hrs;
    p.totalChapters += 1;

    if (COMPLETED_STATUSES.has(status)) {
      completedEffortHours += hrs;
      completedCount += 1;
      p.completedHours += hrs;
      p.completedCount += 1;
    }
    if (REVISED_STATUSES.has(status)) {
      revisedEffortHours += hrs;
      p.revisedHours += hrs;
    }
    paperAcc.set(ch.paper_id, p);
  }

  const byPaper: Record<string, PaperProgressSummary> = {};
  for (const [paperId, p] of paperAcc.entries()) {
    const rem = Math.max(0, p.totalHours - p.completedHours);
    byPaper[paperId] = {
      paperId,
      totalHours: round1(p.totalHours),
      completedHours: round1(p.completedHours),
      remainingHours: round1(rem),
      revisedHours: round1(p.revisedHours),
      firstReadPct: p.totalHours > 0 ? Math.round((p.completedHours / p.totalHours) * 100) : 0,
      revisedPct: p.totalHours > 0 ? Math.round((p.revisedHours / p.totalHours) * 100) : 0,
      completedCount: p.completedCount,
      totalChapters: p.totalChapters,
    };
  }

  const remainingEffortHours = Math.max(0, totalEffortHours - completedEffortHours);
  return {
    totalEffortHours: round1(totalEffortHours),
    completedEffortHours: round1(completedEffortHours),
    remainingEffortHours: round1(remainingEffortHours),
    revisedEffortHours: round1(revisedEffortHours),
    firstReadPct:
      totalEffortHours > 0
        ? Math.round((completedEffortHours / totalEffortHours) * 100)
        : 0,
    revisedPct:
      totalEffortHours > 0
        ? Math.round((revisedEffortHours / totalEffortHours) * 100)
        : 0,
    completedCount,
    totalChapters: chapters.length,
    statusCounts,
    byPaper,
  };
}

export interface TodayTaskItem {
  chapterId: string;
  title: string;
  paperCode: string;
  paperTitle: string;
  effortHours: number;
  href: string;
  kind: "overdue_revision" | "due_revision" | "learning" | "next_chapter";
  status: ChapterProgressStatus;
  dueDate: string | null;
}

/**
 * Builds "Today's tasks" prioritized for daily habit formation:
 * 1. Overdue revisions (oldest due date first)
 * 2. Revisions due today
 * 3. Currently learning chapters
 * 4. Next not-started chapters in syllabus order
 */
export function buildTodaysTasks(
  chapters: ProgressChapterInput[],
  progressByChapterId: Map<string, ProgressSnapshot>,
  todayIST: string,
  limit = 6
): TodayTaskItem[] {
  const overdue: TodayTaskItem[] = [];
  const dueToday: TodayTaskItem[] = [];
  const learning: TodayTaskItem[] = [];
  const nextUp: TodayTaskItem[] = [];

  for (const ch of chapters) {
    const prog = progressByChapterId.get(ch.id);
    const status: ChapterProgressStatus = prog?.status ?? "not_started";
    const due = prog?.next_revision_due_at ?? null;
    const href = `/courses/${ch.courseSlug}/${ch.paperSlug}/${ch.slug}`;

    if (due && COMPLETED_STATUSES.has(status)) {
      if (due < todayIST) {
        overdue.push({
          chapterId: ch.id,
          title: ch.title,
          paperCode: ch.paperCode,
          paperTitle: ch.paperTitle,
          effortHours: Number(ch.effort_hours) || 0,
          href,
          kind: "overdue_revision",
          status,
          dueDate: due,
        });
        continue;
      }
      if (due === todayIST) {
        dueToday.push({
          chapterId: ch.id,
          title: ch.title,
          paperCode: ch.paperCode,
          paperTitle: ch.paperTitle,
          effortHours: Number(ch.effort_hours) || 0,
          href,
          kind: "due_revision",
          status,
          dueDate: due,
        });
        continue;
      }
    }

    if (status === "learning") {
      learning.push({
        chapterId: ch.id,
        title: ch.title,
        paperCode: ch.paperCode,
        paperTitle: ch.paperTitle,
        effortHours: Number(ch.effort_hours) || 0,
        href,
        kind: "learning",
        status,
        dueDate: null,
      });
    } else if (status === "not_started") {
      nextUp.push({
        chapterId: ch.id,
        title: ch.title,
        paperCode: ch.paperCode,
        paperTitle: ch.paperTitle,
        effortHours: Number(ch.effort_hours) || 0,
        href,
        kind: "next_chapter",
        status,
        dueDate: null,
      });
    }
  }

  overdue.sort((a, b) => (a.dueDate ?? "").localeCompare(b.dueDate ?? ""));
  return [...overdue, ...dueToday, ...learning, ...nextUp].slice(0, limit);
}

export function isProgressStatus(value: string): value is ChapterProgressStatus {
  return (PROGRESS_STATUSES as readonly string[]).includes(value);
}

export interface RevisionDueCounts {
  overdue: number;
  dueToday: number;
  total: number;
}

/**
 * Counts revisions due today or overdue (India Standard Time) across completed chapters.
 * Ignores not_started / learning rows even if a stale due date were present.
 */
export function getRevisionDueCounts(
  progressByChapterId: Map<string, ProgressSnapshot>,
  todayIST: string
): RevisionDueCounts {
  let overdue = 0;
  let dueToday = 0;

  for (const prog of progressByChapterId.values()) {
    if (!prog.next_revision_due_at || !COMPLETED_STATUSES.has(prog.status)) {
      continue;
    }
    if (prog.next_revision_due_at < todayIST) {
      overdue += 1;
    } else if (prog.next_revision_due_at === todayIST) {
      dueToday += 1;
    }
  }

  return { overdue, dueToday, total: overdue + dueToday };
}
