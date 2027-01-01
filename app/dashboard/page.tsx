import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ListChecks,
  LogOut,
  RotateCw,
  Settings2,
  Shield,
} from "lucide-react";
import {
  Badge,
  Container,
  DraftBanner,
  PageHeader,
} from "@/components/ui/Primitives";
import { ContributorBadge, RoleBadge } from "@/components/ContributorBadge";
import { formatISTDate } from "@/lib/date";
import { createClient } from "@/lib/supabase/server";
import { getAuthContext } from "@/lib/supabase/queries";
import {
  calculateDailyTarget,
  getDefaultRevisionDays,
} from "@/lib/calculator";
import { getDaysUntilIST } from "@/lib/date";
import {
  buildTodaysTasks,
  computeProgressMetrics,
  getRevisionDueCounts,
  getTodayISTDateKey,
  PROGRESS_LABELS,
  type ProgressChapterInput,
  type ProgressSnapshot,
} from "@/lib/progress";

export const metadata: Metadata = {
  title: "Dashboard",
  robots: { index: false, follow: false },
};

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ denied?: string }>;
}) {
  const ctx = await getAuthContext();
  if (!ctx) {
    redirect("/login?next=/dashboard");
  }

  if (!ctx.profile.onboarding_completed) {
    redirect("/onboarding");
  }

  const params = await searchParams;
  const supabase = await createClient();

  // Best-effort throttled last-active ping (safe if migration isn't applied yet).
  await supabase.rpc("touch_last_active").then(
    () => undefined,
    () => undefined
  );

  const [courseRes, attemptRes, studentPapersRes, unpublishedElectivesRes, contribStatsRes, mySubsRes] =
    await Promise.all([
      ctx.profile.course_id
        ? supabase
            .from("courses")
            .select("*")
            .eq("id", ctx.profile.course_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      ctx.profile.attempt_id
        ? supabase
            .from("attempts")
            .select("*")
            .eq("id", ctx.profile.attempt_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      supabase
        .from("student_papers")
        .select("paper_id, status, removed_reason")
        .eq("user_id", ctx.user.id),
      supabase.rpc("get_my_unpublished_elective_slots"),
      supabase.rpc("get_my_contributor_stats"),
      supabase
        .from("submissions")
        .select("id, title, kind, status, rejection_reason, created_at")
        .eq("user_id", ctx.user.id)
        .order("created_at", { ascending: false })
        .limit(8),
    ]);

  const contribStats =
    !contribStatsRes.error && contribStatsRes.data
      ? (contribStatsRes.data as {
          points?: number;
          approved_count?: number;
          rank?: number | null;
          badge?: string;
        })
      : { points: 0, approved_count: 0, rank: null, badge: "none" };
  const mySubmissions = mySubsRes.error ? [] : (mySubsRes.data ?? []);

  const allStudentPapers = studentPapersRes.data ?? [];
  const activePaperIds = allStudentPapers
    .filter((p) => p.status === "active")
    .map((p) => p.paper_id);
  const removedCount = allStudentPapers.filter((p) => p.status === "removed").length;
  const unpublishedElectives = unpublishedElectivesRes.data ?? [];

  let activePapers: {
    id: string;
    slug: string;
    code: string;
    title: string;
    group_number: number;
    paper_type: string;
    effortHours: number;
    chapterCount: number;
  }[] = [];

  const progressChapters: ProgressChapterInput[] = [];
  let progressTableReady = true;
  const progressMap = new Map<string, ProgressSnapshot>();

  if (activePaperIds.length > 0 && courseRes.data) {
    const [{ data: paperRows }, { data: chapterRows }, progRes] =
      await Promise.all([
        supabase
          .from("papers")
          .select("id, slug, code, title, group_number, paper_type")
          .in("id", activePaperIds)
          .eq("published", true)
          .order("group_number", { ascending: true })
          .order("sort_order", { ascending: true }),
        supabase
          .from("chapters")
          .select("id, paper_id, slug, title, effort_hours, sort_order")
          .in("paper_id", activePaperIds)
          .eq("published", true)
          .order("sort_order", { ascending: true }),
        supabase
          .from("chapter_progress")
          .select(
            "chapter_id, status, first_completed_at, last_revised_at, next_revision_due_at, revision_count"
          )
          .eq("user_id", ctx.user.id),
      ]);

    if (progRes.error) {
      progressTableReady = false;
    } else {
      for (const row of progRes.data ?? []) {
        progressMap.set(row.chapter_id, {
          status: row.status,
          first_completed_at: row.first_completed_at,
          last_revised_at: row.last_revised_at,
          next_revision_due_at: row.next_revision_due_at,
          revision_count: row.revision_count,
        });
      }
    }

    const paperById = new Map((paperRows ?? []).map((p) => [p.id, p]));
    const hoursByPaper: Record<string, number> = {};
    const countByPaper: Record<string, number> = {};

    for (const ch of chapterRows ?? []) {
      const p = paperById.get(ch.paper_id);
      if (!p) continue;
      const h = Number(ch.effort_hours);
      hoursByPaper[ch.paper_id] = (hoursByPaper[ch.paper_id] ?? 0) + h;
      countByPaper[ch.paper_id] = (countByPaper[ch.paper_id] ?? 0) + 1;
      progressChapters.push({
        id: ch.id,
        paper_id: ch.paper_id,
        title: ch.title,
        slug: ch.slug,
        effort_hours: h,
        sort_order: ch.sort_order,
        paperCode: p.code,
        paperSlug: p.slug,
        paperTitle: p.title,
        courseSlug: courseRes.data.slug,
      });
    }

    activePapers = (paperRows ?? []).map((p) => ({
      ...p,
      effortHours: Math.round((hoursByPaper[p.id] ?? 0) * 10) / 10,
      chapterCount: countByPaper[p.id] ?? 0,
    }));
  }

  const todayIST = getTodayISTDateKey();
  const dueCounts = getRevisionDueCounts(progressMap, todayIST);
  const metrics = computeProgressMetrics(progressChapters, progressMap);
  const todaysTasks = buildTodaysTasks(progressChapters, progressMap, todayIST, 6);

  const attempt = attemptRes.data;
  const daysLeft = attempt ? getDaysUntilIST(attempt.exam_start_date) : null;
  const revisionDays = daysLeft !== null ? getDefaultRevisionDays(daysLeft) : 0;
  // Daily target uses REMAINING effort hours so it drops every time a student finishes a chapter!
  const target =
    daysLeft !== null
      ? calculateDailyTarget(metrics.remainingEffortHours, daysLeft, revisionDays)
      : null;
  const availableHours = ctx.profile.daily_hours
    ? Number(ctx.profile.daily_hours)
    : null;
  const overCapacity =
    target?.dailyHours !== null &&
    target?.dailyHours !== undefined &&
    availableHours !== null &&
    target.dailyHours > availableHours;

  return (
    <>
      <PageHeader
        eyebrow={courseRes.data ? courseRes.data.short_name : "Student dashboard"}
        title={
          ctx.profile.full_name
            ? `Welcome back, ${ctx.profile.full_name}.`
            : "Your study dashboard."
        }
        description="Days left, progress bars, and daily target update from remaining effort hours in your active published papers."
      />

      <Container className="py-10 md:py-14 space-y-8">
        {params.denied === "admin" && (
          <DraftBanner title="Admin access required">
            Your account has the <strong>student</strong> role and cannot open{" "}
            <code>/admin</code>.
          </DraftBanner>
        )}

        {!progressTableReady && (
          <DraftBanner title="Progress tracking migration pending">
            Run <code>supabase/migrations/20270101000100_chapter_progress.sql</code>{" "}
            to enable saving chapter completion and revision reminders. Showing
            total syllabus hours for now.
          </DraftBanner>
        )}

        {ctx.profile.is_blocked && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-border bg-danger-soft p-4 text-sm text-ink"
          >
            <AlertTriangle
              className="mt-0.5 h-5 w-5 shrink-0 text-danger"
              aria-hidden="true"
            />
            <div className="space-y-0.5">
              <p className="font-semibold">Your account is currently suspended</p>
              <p className="text-ink-muted">
                You can view your saved subjects, but making changes is disabled.
                {ctx.profile.blocked_reason
                  ? ` Reason: ${ctx.profile.blocked_reason}`
                  : ""}
              </p>
            </div>
          </div>
        )}

        {unpublishedElectives.length > 0 && (
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-2xl border border-border bg-accent-soft p-4 text-sm text-ink sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle
                className="mt-0.5 h-5 w-5 shrink-0 text-accent-text"
                aria-hidden="true"
              />
              <div>
                <p className="font-semibold">
                  An elective you chose is no longer published
                </p>
                <p className="text-ink-muted">
                  Your saved data for{" "}
                  <strong>
                    {unpublishedElectives
                      .map((s) => `${s.slot_label} (Group ${s.group_number})`)
                      .join(", ")}
                  </strong>{" "}
                  is kept safely. Please choose another option.
                </p>
              </div>
            </div>
            <Link
              href="/settings/subjects"
              className="inline-flex h-9 shrink-0 items-center justify-center rounded-xl bg-primary px-4 text-xs font-semibold text-white hover:bg-primary-hover"
            >
              Choose again
            </Link>
          </div>
        )}

        {/* Action bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {attempt && (
              <Badge tone="primary">
                {attempt.label} · {attempt.exam_start_date}
              </Badge>
            )}
            {removedCount > 0 && (
              <Badge tone="accent">
                {removedCount} removed {removedCount === 1 ? "paper" : "papers"} (kept)
              </Badge>
            )}
            {dueCounts.total > 0 && (
              <a
                href="#todays-tasks"
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-accent-soft px-3 py-1 text-xs font-semibold text-accent-text hover:underline tabular-nums"
              >
                <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                {dueCounts.total} {dueCounts.total === 1 ? "revision" : "revisions"} due
                {dueCounts.overdue > 0 ? ` (${dueCounts.overdue} overdue)` : ""}
              </a>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {ctx.profile.role === "admin" && (
              <Link
                href="/admin"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border-strong bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-muted"
              >
                <Shield className="h-4 w-4 text-primary-text" aria-hidden="true" />
                Admin panel
              </Link>
            )}
            <Link
              href="/mistakes"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border-strong bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-muted"
            >
              Mistake notebook
            </Link>
            <Link
              href="/contribute"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border-strong bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-muted"
            >
              Share notes
            </Link>
            <Link
              href="/settings/subjects"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border-strong bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-muted"
            >
              <Settings2 className="h-4 w-4" aria-hidden="true" />
              Manage subjects
            </Link>
            <form action="/auth/signout" method="post">
              <button
                type="submit"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-surface-muted px-4 text-sm font-semibold text-ink hover:bg-border cursor-pointer"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Sign out
              </button>
            </form>
          </div>
        </div>

        {/* Key metrics */}
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-3xl border border-border bg-surface p-6 space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted flex items-center gap-1.5">
              <CalendarClock className="h-4 w-4 text-primary-text" aria-hidden="true" />
              Days left
            </p>
            <p className="font-display text-4xl font-bold tabular-nums text-ink">
              {daysLeft !== null ? daysLeft : "—"}
            </p>
            <p className="text-xs text-ink-muted">
              {attempt
                ? `Until ${attempt.exam_start_date} (IST)`
                : "No exam attempt selected"}
            </p>
          </div>

          <div className="rounded-3xl border border-border bg-surface p-6 space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Remaining effort
            </p>
            <p className="font-display text-4xl font-bold tabular-nums text-ink">
              {metrics.remainingEffortHours}
              <span className="ml-1 text-base font-medium text-ink-muted">
                hrs
              </span>
            </p>
            <p className="text-xs text-ink-muted tabular-nums">
              {metrics.completedEffortHours} of {metrics.totalEffortHours} hrs done
            </p>
          </div>

          <div className="rounded-3xl border border-border bg-surface p-6 space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Revision buffer
            </p>
            <p className="font-display text-4xl font-bold tabular-nums text-accent-text">
              {daysLeft !== null ? revisionDays : "—"}
              {daysLeft !== null && (
                <span className="ml-1 text-base font-medium text-ink-muted">
                  days
                </span>
              )}
            </p>
            <p className="text-xs text-ink-muted">
              Smaller of 30 days or 25% of days left
            </p>
          </div>

          <div className="rounded-3xl border border-border bg-surface p-6 space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Daily target
            </p>
            <p className="font-display text-4xl font-bold tabular-nums text-primary-text">
              {target?.dailyHours !== null && target?.dailyHours !== undefined
                ? target.dailyHours.toFixed(1)
                : "—"}
              {target?.dailyHours !== null && target?.dailyHours !== undefined && (
                <span className="ml-1 text-base font-medium text-ink-muted">
                  hrs/day
                </span>
              )}
            </p>
            <p className="text-xs text-ink-muted">
              {availableHours !== null
                ? `Your capacity: ${availableHours} hrs/day`
                : "Set daily hours in Manage subjects"}
            </p>
          </div>
        </div>

        {/* Overall effort-weighted progress */}
        {metrics.totalChapters > 0 && (
          <section className="rounded-3xl border border-border bg-surface p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-ink">
                Overall progress (effort-weighted)
              </h2>
              <span className="text-xs font-semibold text-ink-muted tabular-nums">
                {metrics.completedCount} / {metrics.totalChapters} chapters completed
              </span>
            </div>

            <div className="space-y-3">
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-medium">
                  <span className="text-ink">First reading</span>
                  <span className="text-primary-text tabular-nums">
                    {metrics.firstReadPct}% ({metrics.completedEffortHours} /{" "}
                    {metrics.totalEffortHours} hrs)
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label="First reading progress"
                  aria-valuenow={metrics.firstReadPct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="h-3 w-full overflow-hidden rounded-full bg-surface-muted"
                >
                  <div
                    className="h-full rounded-full bg-primary transition-all duration-300"
                    style={{ width: `${metrics.firstReadPct}%` }}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-medium">
                  <span className="text-ink">Revised at least once</span>
                  <span className="text-success-text tabular-nums">
                    {metrics.revisedPct}% ({metrics.revisedEffortHours} /{" "}
                    {metrics.totalEffortHours} hrs)
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label="Revision progress"
                  aria-valuenow={metrics.revisedPct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="h-3 w-full overflow-hidden rounded-full bg-surface-muted"
                >
                  <div
                    className="h-full rounded-full bg-success transition-all duration-300"
                    style={{ width: `${metrics.revisedPct}%` }}
                  />
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Today's tasks */}
        {todaysTasks.length > 0 && (
          <section
            id="todays-tasks"
            className="scroll-mt-20 overflow-hidden rounded-3xl border border-border bg-surface"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-muted/60 px-6 py-4">
              <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
                <ListChecks className="h-5 w-5 text-primary-text" aria-hidden="true" />
                Today&apos;s tasks
              </h2>
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tabular-nums">
                {dueCounts.overdue > 0 && (
                  <span className="rounded-full bg-danger-soft px-2.5 py-0.5 text-danger">
                    {dueCounts.overdue} overdue
                  </span>
                )}
                {dueCounts.dueToday > 0 && (
                  <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-accent-text">
                    {dueCounts.dueToday} due today
                  </span>
                )}
                <span className="text-ink-muted">
                  {todaysTasks.length} suggested
                </span>
              </div>
            </div>
            <ul className="divide-y divide-border">
              {todaysTasks.map((task) => {
                const badge =
                  task.kind === "overdue_revision"
                    ? { text: `Overdue · ${task.dueDate}`, tone: "bg-danger-soft text-danger" }
                    : task.kind === "due_revision"
                      ? { text: "Revision due today", tone: "bg-accent-soft text-accent-text" }
                      : task.kind === "learning"
                        ? { text: "In progress", tone: "bg-primary-soft text-primary-text" }
                        : { text: "Up next", tone: "bg-surface-muted text-ink-muted" };
                return (
                  <li key={task.chapterId}>
                    <Link
                      href={task.href}
                      className="flex flex-col gap-2 px-6 py-4 transition-colors hover:bg-surface-muted/50 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${badge.tone}`}
                          >
                            {(task.kind === "overdue_revision" || task.kind === "due_revision") && (
                              <RotateCw className="h-3 w-3" aria-hidden="true" />
                            )}
                            {badge.text}
                          </span>
                          <span className="text-xs font-medium text-ink-muted">
                            Paper {task.paperCode} · {PROGRESS_LABELS[task.status]}
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-ink break-words">
                          {task.title}
                        </p>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-primary-text tabular-nums">
                        Est. ~{task.effortHours} hrs
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
            <p className="border-t border-border bg-surface-muted/35 px-6 py-2.5 text-[11px] text-ink-muted">
              Reminders are currently in-app only (IST dates). Daily email
              digests with an opt-out toggle will be added after custom SMTP
              setup (max 1 email/day).
            </p>
          </section>
        )}

        {/* Pace status */}
        {target && (
          <div
            className={`flex items-start gap-3 rounded-2xl border border-border p-4 text-sm ${
              overCapacity || target.status === "invalid"
                ? "bg-danger-soft text-ink"
                : target.status === "revision_only" || target.status === "intense"
                ? "bg-accent-soft text-ink"
                : "bg-success-soft text-success-text"
            }`}
          >
            {overCapacity ||
            target.status === "invalid" ||
            target.status === "intense" ||
            target.status === "revision_only" ? (
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            )}
            <div className="space-y-1">
              <p className="font-semibold">
                {overCapacity
                  ? `Target (${target.dailyHours?.toFixed(1)} hrs/day) is above your ${availableHours} hrs/day plan.`
                  : target.headline}
              </p>
              <p className="text-ink-muted leading-relaxed">
                {overCapacity
                  ? "Consider prioritizing high-weightage chapters first or adjusting your available daily hours."
                  : target.guidance}
              </p>
            </div>
          </div>
        )}

        {/* My contributions & rank */}
        <section className="overflow-hidden rounded-3xl border border-border bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface-muted/60 px-6 py-4">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-ink">My contributions</h2>
              <ContributorBadge badge={contribStats.badge ?? "none"} />
              <RoleBadge role={ctx.profile.role} />
            </div>
            <Link
              href="/contributors"
              className="text-xs font-semibold text-primary-text hover:underline"
            >
              View leaderboard →
            </Link>
          </div>

          <div className="grid grid-cols-3 divide-x divide-border border-b border-border text-center">
            <div className="p-4">
              <p className="text-xs text-ink-muted">Points</p>
              <p className="font-display text-2xl font-bold text-primary-text tabular-nums">
                {Number(contribStats.points ?? 0)}
              </p>
            </div>
            <div className="p-4">
              <p className="text-xs text-ink-muted">Rank</p>
              <p className="font-display text-2xl font-bold text-ink tabular-nums">
                {contribStats.rank ? `#${contribStats.rank}` : "—"}
              </p>
            </div>
            <div className="p-4">
              <p className="text-xs text-ink-muted">Approved</p>
              <p className="font-display text-2xl font-bold text-ink tabular-nums">
                {Number(contribStats.approved_count ?? 0)}
              </p>
            </div>
          </div>

          {mySubmissions.length === 0 ? (
            <div className="flex flex-col gap-3 px-6 py-6 text-sm text-ink-muted sm:flex-row sm:items-center sm:justify-between">
              <p>
                No submissions yet. Suggest a helpful YouTube lecture on any
                chapter page or share notes to earn points and badges.
              </p>
              <Link
                href="/contribute"
                className="inline-flex h-9 shrink-0 items-center justify-center rounded-xl bg-primary px-4 text-xs font-semibold text-white hover:bg-primary-hover"
              >
                Contribute now
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {mySubmissions.map((sub) => (
                <li key={sub.id} className="px-6 py-3.5 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span className="rounded bg-surface-muted px-1.5 py-0.5 text-[10px] font-bold uppercase text-ink-muted">
                        {sub.kind}
                      </span>
                      <p className="truncate text-sm font-semibold text-ink">
                        {sub.title}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 text-xs">
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-semibold capitalize ${
                          sub.status === "approved"
                            ? "bg-success-soft text-success-text"
                            : sub.status === "rejected" || sub.status === "hidden"
                              ? "bg-danger-soft text-danger"
                              : "bg-accent-soft text-accent-text"
                        }`}
                      >
                        {sub.status}
                      </span>
                      <span className="text-ink-muted tabular-nums">
                        {formatISTDate(sub.created_at)}
                      </span>
                    </div>
                  </div>
                  {sub.status === "rejected" && sub.rejection_reason && (
                    <p className="text-xs text-danger">
                      Reason: {sub.rejection_reason}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Active papers with per-paper effort-weighted progress bars */}
        <section className="overflow-hidden rounded-3xl border border-border bg-surface">
          <div className="flex items-center justify-between border-b border-border bg-surface-muted/60 px-6 py-4">
            <h2 className="text-lg font-bold text-ink">Active papers</h2>
            <span className="text-xs font-semibold text-ink-muted tabular-nums">
              {activePapers.length} active
            </span>
          </div>
          {activePapers.length === 0 ? (
            <div className="px-6 py-8 text-sm text-ink-muted">
              No active published papers selected yet. Visit{" "}
              <Link
                href="/settings/subjects"
                className="text-primary-text underline"
              >
                Manage subjects
              </Link>{" "}
              to choose your groups and papers.
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {activePapers.map((paper) => {
                const pStats = metrics.byPaper[paper.id];
                const pct = pStats?.firstReadPct ?? 0;
                const revPct = pStats?.revisedPct ?? 0;
                return (
                  <li key={paper.id} className="px-6 py-4 space-y-2.5">
                    <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="text-xs font-semibold text-ink-muted">
                          {courseRes.data?.has_groups === false
                            ? `Paper ${paper.code}`
                            : `Group ${paper.group_number} · Paper ${paper.code}`}
                          {paper.paper_type === "elective" ? " · Elective" : ""}
                        </p>
                        {courseRes.data ? (
                          <Link
                            href={`/courses/${courseRes.data.slug}/${paper.slug}`}
                            className="text-base font-semibold text-ink hover:text-primary-text hover:underline"
                          >
                            {paper.title}
                          </Link>
                        ) : (
                          <p className="text-base font-semibold text-ink">
                            {paper.title}
                          </p>
                        )}
                      </div>
                      <p className="text-xs font-semibold text-ink-muted tabular-nums">
                        {pStats?.completedCount ?? 0}/{paper.chapterCount} ch ·{" "}
                        {pStats?.remainingHours ?? paper.effortHours} hrs left
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-surface-muted">
                        <div
                          className="h-full rounded-full bg-primary transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                        {revPct > 0 && (
                          <div
                            className="absolute inset-y-0 left-0 rounded-full bg-success transition-all duration-300"
                            style={{ width: `${revPct}%` }}
                          />
                        )}
                      </div>
                      <span className="w-10 text-right text-xs font-semibold text-ink-muted tabular-nums">
                        {pct}%
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </Container>
    </>
  );
}
