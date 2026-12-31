import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BookOpen, FileText } from "lucide-react";
import { Breadcrumbs } from "@/components/admin/AdminPrimitives";
import { UserBlockControl } from "@/components/admin/UserBlockControl";
import { createClient } from "@/lib/supabase/server";
import { formatISTDate, formatISTDateTime } from "@/lib/date";
import { isUuid } from "@/lib/validation";

type UserDetailPayload = {
  profile: {
    id: string;
    full_name: string;
    email: string;
    role: "student" | "admin";
    daily_hours: number | null;
    onboarding_completed: boolean;
    is_blocked: boolean;
    blocked_at: string | null;
    blocked_reason: string | null;
    created_at: string;
    last_active_at: string | null;
    course_name: string | null;
    course_short_name: string | null;
    attempt_label: string | null;
    attempt_date: string | null;
  };
  groups: number[];
  papers: {
    paper_id: string;
    code: string;
    title: string;
    group_number: number;
    paper_type: string;
    status: "active" | "removed";
    removed_reason: string | null;
    published: boolean;
  }[];
  elective_slots: {
    slot_id: string;
    label: string;
    group_number: number;
    status: "selected" | "removed";
    selected_paper_code: string | null;
    selected_paper_title: string | null;
    removed_reason: string | null;
  }[];
  submissions: {
    id: string;
    title: string;
    status: string;
    created_at: string;
  }[];
};

const REASON_LABEL: Record<string, string> = {
  exempted: "Exempted",
  already_cleared: "Already cleared",
  studying_later: "Studying later",
};

export default async function AdminUserDetailPage({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  const { userId } = await params;
  if (!isUuid(userId)) {
    notFound();
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_get_user_detail", {
    p_user_id: userId,
  });

  if (error) {
    return (
      <div className="space-y-4">
        <Breadcrumbs
          items={[
            { label: "Admin", href: "/admin" },
            { label: "Users", href: "/admin/users" },
            { label: "Error" },
          ]}
        />
        <div
          role="alert"
          className="rounded-2xl border border-border bg-danger-soft p-4 text-sm text-ink"
        >
          Could not load user detail: <strong>{error.message}</strong>
        </div>
      </div>
    );
  }

  const detail = data as unknown as UserDetailPayload | null;
  if (!detail?.profile) {
    notFound();
  }

  const p = detail.profile;
  const displayName = p.full_name || p.email;

  return (
    <div className="space-y-6">
      <Breadcrumbs
        items={[
          { label: "Admin", href: "/admin" },
          { label: "Users", href: "/admin/users" },
          { label: displayName },
        ]}
      />

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <Link
            href="/admin/users"
            className="inline-flex items-center gap-1 text-xs font-semibold text-primary-text hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to users
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-3xl font-bold text-ink">
              {p.full_name || "No name yet"}
            </h1>
            {p.is_blocked ? (
              <span className="rounded-full bg-danger-soft px-2.5 py-0.5 text-xs font-semibold text-danger">
                Suspended
              </span>
            ) : p.role === "admin" ? (
              <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-semibold text-primary-text">
                Admin
              </span>
            ) : (
              <span className="rounded-full bg-success-soft px-2.5 py-0.5 text-xs font-semibold text-success-text">
                Student
              </span>
            )}
          </div>
          <p className="text-sm text-ink-muted">{p.email}</p>
        </div>

        {p.role === "student" ? (
          <UserBlockControl
            userId={p.id}
            userLabel={displayName}
            isBlocked={p.is_blocked}
          />
        ) : (
          <span className="rounded-xl border border-border bg-surface-muted px-3.5 py-2 text-xs font-medium text-ink-muted">
            Admin accounts cannot be blocked or edited here.
          </span>
        )}
      </div>

      {p.is_blocked && (
        <div
          role="alert"
          className="rounded-2xl border border-border bg-danger-soft p-4 text-sm text-ink space-y-1"
        >
          <p className="font-semibold">
            Suspended on {formatISTDateTime(p.blocked_at)}
          </p>
          {p.blocked_reason && (
            <p className="text-ink-muted">Reason: {p.blocked_reason}</p>
          )}
        </div>
      )}

      {/* Summary card */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-border bg-surface p-4 space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            Course
          </p>
          <p className="text-sm font-semibold text-ink">
            {p.course_name ?? "Not chosen"}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-surface p-4 space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            Target attempt
          </p>
          <p className="text-sm font-semibold text-ink">
            {p.attempt_label
              ? `${p.attempt_label} (${p.attempt_date ?? ""})`
              : "Not chosen"}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-surface p-4 space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            Joined (IST)
          </p>
          <p className="text-sm font-semibold text-ink">
            {formatISTDate(p.created_at)}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-surface p-4 space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            Last active (IST)
          </p>
          <p className="text-sm font-semibold text-ink">
            {formatISTDateTime(p.last_active_at)}
          </p>
        </div>
      </section>

      {/* Selected subjects */}
      <section className="overflow-hidden rounded-3xl border border-border bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-muted/60 px-6 py-4">
          <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
            <BookOpen className="h-5 w-5 text-primary-text" aria-hidden="true" />
            Selected subjects
          </h2>
          <div className="flex flex-wrap gap-2 text-xs font-semibold text-ink-muted">
            {detail.groups.length > 0 && (
              <span>
                {detail.groups.map((g) => `Group ${g}`).join(" · ")}
              </span>
            )}
            {p.daily_hours !== null && (
              <span>· {p.daily_hours} hrs/day</span>
            )}
          </div>
        </div>

        {detail.papers.length === 0 && detail.elective_slots.length === 0 ? (
          <div className="px-6 py-8 text-sm text-ink-muted">
            This user has not selected any subjects yet.
          </div>
        ) : (
          <div className="divide-y divide-border">
            {detail.papers.map((paper) => (
              <div
                key={paper.paper_id}
                className="flex flex-wrap items-center justify-between gap-2 px-6 py-3.5 text-sm"
              >
                <div>
                  <p className="text-xs font-semibold text-ink-muted">
                    Group {paper.group_number} · Paper {paper.code}
                    {paper.paper_type === "elective" ? " · Elective" : ""}
                    {!paper.published ? " · Unpublished" : ""}
                  </p>
                  <p className="font-semibold text-ink">{paper.title}</p>
                </div>
                {paper.status === "active" ? (
                  <span className="rounded-full bg-success-soft px-2.5 py-0.5 text-xs font-semibold text-success-text">
                    Active
                  </span>
                ) : (
                  <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-xs font-semibold text-ink-muted">
                    Removed
                    {paper.removed_reason
                      ? ` · ${REASON_LABEL[paper.removed_reason] ?? paper.removed_reason}`
                      : ""}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Submissions */}
      <section className="overflow-hidden rounded-3xl border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border bg-surface-muted/60 px-6 py-4">
          <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
            <FileText className="h-5 w-5 text-primary-text" aria-hidden="true" />
            Submissions
          </h2>
          <span className="text-xs font-semibold text-ink-muted tabular-nums">
            {detail.submissions.length}
          </span>
        </div>

        {detail.submissions.length === 0 ? (
          <div className="px-6 py-8 text-sm text-ink-muted">
            No submissions yet.
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {detail.submissions.map((sub) => (
              <li
                key={sub.id}
                className="flex items-center justify-between gap-2 px-6 py-3.5 text-sm"
              >
                <span className="font-semibold text-ink">{sub.title}</span>
                <span className="text-xs font-semibold text-ink-muted">
                  {sub.status} · {formatISTDate(sub.created_at)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
