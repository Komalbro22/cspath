import Link from "next/link";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileClock,
  Flag,
  UserPlus,
  Users,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { StorageUsageCard } from "@/components/admin/StorageUsageBanner";
import type { StorageUsagePayload } from "@/lib/format";
import { getTodayInIST } from "@/lib/date";

type DashboardCounts = {
  total_students: number;
  new_7d: number;
  active_7d: number;
  active_30d: number;
  blocked_students: number;
  pending_submissions: number;
  open_reports: number;
  needs_attention: number;
  courses: number;
  papers: number;
  draft_papers: number;
  chapters: number;
  draft_chapters: number;
  elective_slots: number;
  attempts: number;
  draft_attempts: number;
  lectures: number;
  notes: number;
};

export default async function AdminOverviewPage() {
  const supabase = await createClient();
  const today = getTodayInIST();

  const [
    countsRes,
    storageRes,
    { data: courses },
    { data: papers },
    { data: chapters },
    { data: attempts },
    { data: slots },
    { count: lecturesCount },
    { count: notesCount },
  ] = await Promise.all([
    supabase.rpc("admin_dashboard_counts"),
    supabase.rpc("admin_storage_usage"),
    supabase.from("courses").select("id, name, short_name, slug, published"),
    supabase
      .from("papers")
      .select("id, course_id, title, code, paper_type, slot_id, published"),
    supabase.from("chapters").select("id, paper_id, title, published"),
    supabase
      .from("attempts")
      .select("id, course_id, label, exam_start_date, published"),
    supabase
      .from("elective_slots")
      .select("id, course_id, group_number, paper_number, label"),
    supabase.from("lectures").select("*", { count: "exact", head: true }),
    supabase.from("notes").select("*", { count: "exact", head: true }),
  ]);

  const migrationPending = Boolean(countsRes.error);
  const rpcCounts = !countsRes.error && countsRes.data
    ? (countsRes.data as unknown as DashboardCounts)
    : null;
  const storageUsage =
    !storageRes.error && storageRes.data
      ? (storageRes.data as unknown as StorageUsagePayload)
      : null;

  const courseList = courses ?? [];
  const paperList = papers ?? [];
  const chapterList = chapters ?? [];
  const attemptList = attempts ?? [];
  const slotList = slots ?? [];

  const chapterCountByPaper = new Map<string, number>();
  for (const ch of chapterList) {
    chapterCountByPaper.set(
      ch.paper_id,
      (chapterCountByPaper.get(ch.paper_id) ?? 0) + 1
    );
  }

  const publishedOptionsBySlot = new Map<string, number>();
  for (const p of paperList) {
    if (p.paper_type === "elective" && p.slot_id && p.published) {
      publishedOptionsBySlot.set(
        p.slot_id,
        (publishedOptionsBySlot.get(p.slot_id) ?? 0) + 1
      );
    }
  }

  const courseNameById = new Map(courseList.map((c) => [c.id, c.short_name]));

  // Build "Needs attention" items
  const attention: { kind: string; title: string; detail: string; href: string }[] = [];

  for (const course of courseList) {
    if (!course.published) {
      attention.push({
        kind: "Unpublished course",
        title: course.name,
        detail: "Hidden from students and onboarding.",
        href: `/admin/courses/${course.id}`,
      });
    } else {
      const hasFuture = attemptList.some(
        (a) =>
          a.course_id === course.id &&
          a.published &&
          a.exam_start_date >= today
      );
      if (!hasFuture) {
        attention.push({
          kind: "No future attempt",
          title: course.name,
          detail:
            "Add and publish an upcoming exam date so students can see days left.",
          href: `/admin/attempts`,
        });
      }
    }
  }

  for (const slot of slotList) {
    const optCount = publishedOptionsBySlot.get(slot.id) ?? 0;
    if (optCount === 0) {
      attention.push({
        kind: "Empty elective slot",
        title: `${courseNameById.get(slot.course_id) ?? "Course"} · Group ${slot.group_number} · Paper ${slot.paper_number} (${slot.label})`,
        detail: "No published elective options added yet.",
        href: `/admin/courses/${slot.course_id}`,
      });
    }
  }

  for (const paper of paperList) {
    const chCount = chapterCountByPaper.get(paper.id) ?? 0;
    if (chCount === 0) {
      attention.push({
        kind: "No chapters",
        title: `${courseNameById.get(paper.course_id) ?? "Course"} · Paper ${paper.code}: ${paper.title}`,
        detail: "Add chapters with effort hours to power student daily targets.",
        href: `/admin/papers/${paper.id}`,
      });
    }
    if (!paper.published) {
      attention.push({
        kind: "Unpublished paper",
        title: `${courseNameById.get(paper.course_id) ?? "Course"} · Paper ${paper.code}: ${paper.title}`,
        detail: "Verify from ICSI before switching to Published.",
        href: `/admin/courses/${paper.course_id}`,
      });
    }
  }

  const metricCards = [
    {
      label: "Total students",
      value: rpcCounts ? rpcCounts.total_students : "—",
      sub:
        rpcCounts && rpcCounts.blocked_students > 0
          ? `${rpcCounts.blocked_students} suspended`
          : "View all student accounts",
      href: "/admin/users",
      icon: Users,
      tone: "primary" as const,
    },
    {
      label: "New this week",
      value: rpcCounts ? rpcCounts.new_7d : "—",
      sub: "Joined in the last 7 days",
      href: "/admin/users?filter=new_7d",
      icon: UserPlus,
      tone: "success" as const,
    },
    {
      label: "Active (7 days)",
      value: rpcCounts ? rpcCounts.active_7d : "—",
      sub: "Signed in or visited recently",
      href: "/admin/users?filter=active_7d",
      icon: Activity,
      tone: "primary" as const,
    },
    {
      label: "Active (30 days)",
      value: rpcCounts ? rpcCounts.active_30d : "—",
      sub: "Active within last 30 days",
      href: "/admin/users?filter=active_30d",
      icon: Activity,
      tone: "neutral" as const,
    },
    {
      label: "Pending submissions",
      value: rpcCounts ? rpcCounts.pending_submissions : 0,
      sub: "Review student notes",
      href: "/admin/submissions?status=pending",
      icon: FileClock,
      tone:
        rpcCounts && rpcCounts.pending_submissions > 0
          ? ("accent" as const)
          : ("neutral" as const),
    },
    {
      label: "Open reports",
      value: rpcCounts ? rpcCounts.open_reports : 0,
      sub: "Review reported items",
      href: "/admin/reports?status=open",
      icon: Flag,
      tone:
        rpcCounts && rpcCounts.open_reports > 0
          ? ("accent" as const)
          : ("neutral" as const),
    },
    {
      label: "Needs attention",
      value: attention.length,
      sub: "Syllabus items to review",
      href: "#needs-attention",
      icon: AlertCircle,
      tone: attention.length > 0 ? ("accent" as const) : ("success" as const),
    },
  ];

  const draftChapters = chapterList.filter((c) => !c.published).length;
  const draftAttempts = attemptList.filter((a) => !a.published).length;

  const syllabusStats = [
    { label: "Courses", value: courseList.length, href: "/admin/courses" },
    {
      label: "Papers",
      value: paperList.length,
      sub: `${paperList.filter((p) => !p.published).length} draft`,
      href: "/admin/courses",
    },
    {
      label: "Chapters",
      value: chapterList.length,
      sub: `${draftChapters} draft`,
      href: "/admin/courses",
    },
    { label: "Elective slots", value: slotList.length, href: "/admin/courses" },
    {
      label: "Attempts",
      value: attemptList.length,
      sub: `${draftAttempts} draft`,
      href: "/admin/attempts",
    },
    {
      label: "Lectures / Notes",
      value: `${lecturesCount ?? 0} / ${notesCount ?? 0}`,
      href: "/admin/courses",
    },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-3xl font-bold text-ink">Overview</h1>
          <p className="text-sm text-ink-muted">
            Live student metrics, moderation queues, and syllabus checks from
            your database.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/analytics"
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-border-strong bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-muted"
          >
            View analytics
          </Link>
          <Link
            href="/admin/courses"
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover"
          >
            Manage courses
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {migrationPending && (
        <div
          role="alert"
          className="rounded-2xl border border-border bg-accent-soft p-4 text-sm text-ink space-y-1"
        >
          <p className="font-semibold">Part 1 database migration required</p>
          <p className="text-ink-muted">
            Student counts, users, analytics, and audit logs will populate once{" "}
            <code className="break-all text-ink">
              supabase/migrations/20261231000200_admin_part1_users_analytics_logs.sql
            </code>{" "}
            is run in the CS Path Supabase SQL Editor.
          </p>
        </div>
      )}

      {/* Primary actionable cards */}
      <section aria-label="Key metrics" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {metricCards.map((card) => {
          const Icon = card.icon;
          const badgeClass =
            card.tone === "primary"
              ? "bg-primary-soft text-primary-text"
              : card.tone === "success"
              ? "bg-success-soft text-success-text"
              : card.tone === "accent"
              ? "bg-accent-soft text-accent-text"
              : "bg-surface-muted text-ink-muted";

          const inner = (
            <div className="flex h-full flex-col justify-between gap-4 rounded-2xl border border-border bg-surface p-5 transition-colors hover:border-border-strong">
              <div className="flex items-start justify-between gap-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  {card.label}
                </p>
                <span
                  className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${badgeClass}`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <div className="space-y-1">
                <p className="font-display text-3xl font-bold tabular-nums text-ink">
                  {card.value}
                </p>
                <p className="text-xs text-ink-muted flex items-center justify-between gap-2">
                  <span>{card.sub}</span>
                  {card.href && (
                    <ArrowRight
                      className="h-3.5 w-3.5 shrink-0 text-primary-text"
                      aria-hidden="true"
                    />
                  )}
                </p>
              </div>
            </div>
          );

          if (!card.href) {
            return (
              <div key={card.label} className="opacity-85">
                {inner}
              </div>
            );
          }

          return (
            <Link
              key={card.label}
              href={card.href}
              className="block rounded-2xl focus-visible:outline-2"
            >
              {inner}
            </Link>
          );
        })}
      </section>

      {/* Syllabus summary */}
      <StorageUsageCard
        usage={storageUsage}
        migrationError={Boolean(storageRes.error)}
        showLinkToSubmissions
      />

      <section aria-label="Syllabus summary" className="space-y-3">
        <h2 className="text-base font-bold text-ink">Syllabus coverage</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {syllabusStats.map((s) => (
            <Link
              key={s.label}
              href={s.href}
              className="rounded-2xl border border-border bg-surface px-5 py-4 transition-colors hover:border-border-strong flex items-center justify-between gap-3"
            >
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  {s.label}
                </p>
                <p className="font-display text-2xl font-bold tabular-nums text-ink">
                  {s.value}
                </p>
              </div>
              {s.sub && (
                <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-accent-text">
                  {s.sub}
                </span>
              )}
            </Link>
          ))}
        </div>
      </section>

      {/* Needs attention list */}
      <section
        id="needs-attention"
        className="scroll-mt-6 overflow-hidden rounded-3xl border border-border bg-surface"
      >
        <div className="flex items-center justify-between border-b border-border bg-surface-muted/60 px-6 py-4">
          <h2 className="text-lg font-bold text-ink">Needs attention</h2>
          <span className="text-xs font-semibold text-ink-muted tabular-nums">
            {attention.length} {attention.length === 1 ? "item" : "items"}
          </span>
        </div>

        {attention.length === 0 ? (
          <div className="flex items-center gap-2.5 px-6 py-8 text-sm text-success-text font-medium">
            <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
            Everything looks published and ready for students.
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {attention.map((item, idx) => (
              <li
                key={`${item.kind}-${item.title}-${idx}`}
                className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-accent-text"
                    aria-hidden="true"
                  />
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wide text-accent-text">
                      {item.kind}
                    </p>
                    <p className="text-sm font-semibold text-ink truncate">
                      {item.title}
                    </p>
                    <p className="text-xs text-ink-muted">{item.detail}</p>
                  </div>
                </div>
                <Link
                  href={item.href}
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-border-strong bg-bg px-3 text-xs font-semibold text-ink hover:bg-surface-muted"
                >
                  Open
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
