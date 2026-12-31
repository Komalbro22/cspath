import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  LogOut,
  Settings2,
  Shield,
} from "lucide-react";
import {
  Badge,
  Container,
  DraftBanner,
  PageHeader,
} from "@/components/ui/Primitives";
import { createClient } from "@/lib/supabase/server";
import { getAuthContext } from "@/lib/supabase/queries";
import {
  calculateDailyTarget,
  getDefaultRevisionDays,
} from "@/lib/calculator";
import { getDaysUntilIST } from "@/lib/date";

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

  const [courseRes, attemptRes, studentPapersRes, unpublishedElectivesRes] =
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
    ]);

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

  let totalEffortHours = 0;

  if (activePaperIds.length > 0) {
    const [{ data: paperRows }, { data: chapterRows }] = await Promise.all([
      supabase
        .from("papers")
        .select("id, slug, code, title, group_number, paper_type")
        .in("id", activePaperIds)
        .eq("published", true)
        .order("group_number", { ascending: true })
        .order("sort_order", { ascending: true }),
      supabase
        .from("chapters")
        .select("paper_id, effort_hours")
        .in("paper_id", activePaperIds)
        .eq("published", true),
    ]);

    const publishedIds = new Set((paperRows ?? []).map((p) => p.id));
    const hoursByPaper: Record<string, number> = {};
    const countByPaper: Record<string, number> = {};

    for (const ch of chapterRows ?? []) {
      if (!publishedIds.has(ch.paper_id)) continue;
      const h = Number(ch.effort_hours);
      hoursByPaper[ch.paper_id] = (hoursByPaper[ch.paper_id] ?? 0) + h;
      countByPaper[ch.paper_id] = (countByPaper[ch.paper_id] ?? 0) + 1;
      totalEffortHours += h;
    }

    activePapers = (paperRows ?? []).map((p) => ({
      ...p,
      effortHours: Math.round((hoursByPaper[p.id] ?? 0) * 10) / 10,
      chapterCount: countByPaper[p.id] ?? 0,
    }));
  }

  const attempt = attemptRes.data;
  const daysLeft = attempt ? getDaysUntilIST(attempt.exam_start_date) : null;
  const revisionDays = daysLeft !== null ? getDefaultRevisionDays(daysLeft) : 0;
  const target =
    daysLeft !== null
      ? calculateDailyTarget(totalEffortHours, daysLeft, revisionDays)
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
        description="Days left and daily target count only your active published papers."
      />

      <Container className="py-10 md:py-14 space-y-8">
        {params.denied === "admin" && (
          <DraftBanner title="Admin access required">
            Your account has the <strong>student</strong> role and cannot open{" "}
            <code>/admin</code>.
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
              href="/contribute"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border-strong bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-muted"
            >
              Share notes
            </Link>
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
                ? `Until ${attempt.exam_start_date}`
                : "No exam attempt selected"}
            </p>
          </div>

          <div className="rounded-3xl border border-border bg-surface p-6 space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Active effort hours
            </p>
            <p className="font-display text-4xl font-bold tabular-nums text-ink">
              {Math.round(totalEffortHours * 10) / 10}
              <span className="ml-1 text-base font-medium text-ink-muted">
                hrs
              </span>
            </p>
            <p className="text-xs text-ink-muted">
              From published chapters in active papers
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

        {/* Active papers */}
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
              {activePapers.map((paper) => (
                <li
                  key={paper.id}
                  className="flex flex-col gap-1 px-6 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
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
                    {paper.chapterCount} chapters · {paper.effortHours} hrs
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </Container>
    </>
  );
}
