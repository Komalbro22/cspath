import Link from "next/link";
import { ChevronLeft, ChevronRight, ExternalLink, FileClock } from "lucide-react";
import { Breadcrumbs } from "@/components/admin/AdminPrimitives";
import { SubmissionReviewControls } from "@/components/admin/SubmissionReviewControls";
import { CleanupOrphansButton } from "@/components/admin/CleanupOrphansButton";
import { StorageUsageCard } from "@/components/admin/StorageUsageBanner";
import type { StorageUsagePayload } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { getAuthContext } from "@/lib/supabase/queries";
import { formatISTDateTime } from "@/lib/date";
import { buildYouTubeEmbedUrl } from "@/lib/validation";

type AdminSubmissionItem = {
  id: string;
  user_id: string;
  contributor_name: string;
  contributor_email: string | null;
  chapter_id: string;
  chapter_title: string;
  paper_code: string;
  paper_title: string;
  course_name: string;
  kind: "pdf" | "link" | "lecture";
  title: string;
  source_url: string | null;
  file_path: string | null;
  original_filename: string | null;
  file_size_bytes: number | null;
  youtube_id?: string | null;
  faculty_name?: string;
  reason_note?: string;
  attempt_tag?: string;
  flagged_spam?: boolean;
  created_lecture_id?: string | null;
  ownership_confirmed: boolean;
  source_attribution: string;
  status: "pending" | "approved" | "rejected" | "hidden";
  auto_hide_disabled: boolean;
  rejection_reason: string | null;
  reviewed_at: string | null;
  created_at: string;
};

type ResponsePayload = {
  items: AdminSubmissionItem[];
  total: number;
  page: number;
  page_size: number;
};

const TABS = [
  { key: "pending", label: "Pending" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
  { key: "hidden", label: "Hidden" },
  { key: "all", label: "All" },
];

const PAGE_SIZE = 25;

function formatBytes(bytes: number | null): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default async function AdminSubmissionsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; page?: string }>;
}) {
  const params = await searchParams;
  const status = TABS.some((t) => t.key === params.status)
    ? (params.status as string)
    : "pending";
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  const auth = await getAuthContext();
  const isFullAdmin = auth?.profile.role === "admin";
  const supabase = await createClient();
  const [subsRes, orphansRes, storageRes] = await Promise.all([
    supabase.rpc("admin_list_submissions", {
      p_status: status,
      p_page: page,
      p_page_size: PAGE_SIZE,
    }),
    isFullAdmin
      ? supabase.rpc("admin_list_orphan_submission_files", {
          p_older_than_hours: 24,
        })
      : Promise.resolve({ data: [], error: null }),
    isFullAdmin
      ? supabase.rpc("admin_storage_usage")
      : Promise.resolve({ data: null, error: null }),
  ]);

  const payload = !subsRes.error && subsRes.data
    ? (subsRes.data as unknown as ResponsePayload)
    : null;
  const items = payload?.items ?? [];
  const total = payload?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const orphanCount = orphansRes.error ? 0 : (orphansRes.data?.length ?? 0);
  const storageUsage =
    !storageRes.error && storageRes.data
      ? (storageRes.data as unknown as StorageUsagePayload)
      : null;

  const buildHref = (next: { status?: string; page?: number }) => {
    const sp = new URLSearchParams();
    const sVal = next.status ?? status;
    const pVal = next.page ?? 1;
    if (sVal && sVal !== "pending") sp.set("status", sVal);
    if (pVal > 1) sp.set("page", String(pVal));
    const qs = sp.toString();
    return qs ? `/admin/submissions?${qs}` : "/admin/submissions";
  };

  return (
    <div className="space-y-6">
      <Breadcrumbs
        items={[
          { label: "Admin", href: "/admin" },
          { label: "Submissions" },
        ]}
      />

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-3xl font-bold text-ink">Submissions</h1>
          <p className="text-sm text-ink-muted">
            Preview pending PDFs and links before publishing them under the
            contributor&apos;s display name.
          </p>
        </div>
        {isFullAdmin && !subsRes.error && <CleanupOrphansButton orphanCount={orphanCount} />}
      </div>

      {subsRes.error && (
        <div
          role="alert"
          className="rounded-2xl border border-border bg-accent-soft p-4 text-sm text-ink"
        >
          Could not load submissions: <strong>{subsRes.error.message}</strong>.
          Make sure{" "}
          <code className="break-all">
            20261231000300_admin_part2_submissions_reports.sql
          </code>{" "}
          has been run in Supabase SQL Editor.
        </div>
      )}

      {isFullAdmin && (
        <StorageUsageCard
          usage={storageUsage}
          migrationError={Boolean(storageRes.error)}
        />
      )}

      {/* Status tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-border bg-surface p-3.5">
        {TABS.map((t) => {
          const active = status === t.key;
          return (
            <Link
              key={t.key}
              href={buildHref({ status: t.key, page: 1 })}
              aria-current={active ? "page" : undefined}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                active
                  ? "bg-primary text-white"
                  : "border border-border bg-bg text-ink-muted hover:text-ink hover:bg-surface-muted"
              }`}
            >
              {t.label}
            </Link>
          );
        })}
      </div>

      <section className="overflow-hidden rounded-3xl border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border bg-surface-muted/60 px-6 py-3.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            {TABS.find((t) => t.key === status)?.label ?? "Submissions"}
          </p>
          <span className="text-xs font-semibold text-ink-muted tabular-nums">
            {total} {total === 1 ? "item" : "items"}
          </span>
        </div>

        {items.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-surface-muted text-ink-muted">
              <FileClock className="h-5 w-5" aria-hidden="true" />
            </span>
            <p className="text-sm font-semibold text-ink">
              No {status === "all" ? "" : status} submissions
            </p>
            <p className="text-xs text-ink-muted">
              Student note submissions appear here as soon as they are submitted
              from /contribute.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {items.map((sub) => (
              <li key={sub.id} className="space-y-3 px-6 py-5">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="space-y-1.5 min-w-0">
                    <p className="text-xs font-semibold text-ink-muted">
                      {sub.course_name} · Paper {sub.paper_code} ·{" "}
                      <Link
                        href={`/chapters/${sub.chapter_id}`}
                        className="text-primary-text hover:underline"
                      >
                        {sub.chapter_title}
                      </Link>
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-bold text-ink">{sub.title}</h2>
                      <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[11px] font-semibold uppercase text-ink-muted">
                        {sub.kind}
                      </span>
                      <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-semibold capitalize text-primary-text">
                        {sub.status}
                      </span>
                      {sub.flagged_spam && (
                        <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[11px] font-semibold text-danger">
                          Rapid submit flag
                        </span>
                      )}
                      {sub.attempt_tag && (
                        <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[11px] font-semibold text-ink-muted">
                          {sub.attempt_tag}
                        </span>
                      )}
                      {sub.auto_hide_disabled && (
                        <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent-text">
                          Auto-hide locked
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-ink-muted">
                      By{" "}
                      <Link
                        href={`/admin/users/${sub.user_id}`}
                        className="font-semibold text-ink hover:text-primary-text hover:underline"
                      >
                        {sub.contributor_name}
                      </Link>
                      {sub.contributor_email ? ` (${sub.contributor_email})` : ""} ·{" "}
                      {formatISTDateTime(sub.created_at)}
                    </p>
                    {sub.kind === "lecture" ? (
                      <div className="space-y-2.5 pt-1 max-w-md">
                        <p className="text-xs text-ink-muted">
                          Faculty / channel:{" "}
                          <strong className="text-ink">{sub.faculty_name || "—"}</strong>
                          {sub.reason_note ? ` · Reason: ${sub.reason_note}` : ""}
                        </p>
                        {sub.youtube_id && (
                          <div className="overflow-hidden rounded-2xl border border-border bg-black aspect-video w-full">
                            <iframe
                              src={buildYouTubeEmbedUrl(sub.youtube_id)}
                              title={`Preview: ${sub.title}`}
                              allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                              allowFullScreen
                              loading="lazy"
                              className="h-full w-full border-0"
                            />
                          </div>
                        )}
                      </div>
                    ) : (
                      <>
                        <p className="text-xs text-ink-muted">
                          {sub.ownership_confirmed ? "Confirmed own work" : "Third-party source"}
                          {sub.source_attribution ? ` · Source: ${sub.source_attribution}` : ""}
                        </p>
                        <div className="pt-1">
                          {sub.kind === "pdf" ? (
                            <a
                              href={`/api/submissions/${sub.id}/file`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border-strong bg-bg px-3 text-xs font-semibold text-primary-text hover:bg-surface-muted"
                            >
                              Preview PDF ({formatBytes(sub.file_size_bytes)})
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            </a>
                          ) : (
                            sub.source_url && (
                              <a
                                href={sub.source_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border-strong bg-bg px-3 text-xs font-semibold text-primary-text hover:bg-surface-muted"
                              >
                                Open submitted link
                                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                              </a>
                            )
                          )}
                        </div>
                      </>
                    )}
                    {sub.rejection_reason && (
                      <p className="rounded-lg bg-danger-soft px-3 py-1.5 text-xs text-ink">
                        <strong>Rejection reason:</strong> {sub.rejection_reason}
                      </p>
                    )}
                  </div>

                  <div className="shrink-0">
                    <SubmissionReviewControls
                      submissionId={sub.id}
                      title={sub.title}
                      currentStatus={sub.status}
                    />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-border bg-surface-muted/30 px-5 py-3 text-xs text-ink-muted">
            <span className="tabular-nums">
              Page {page} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              {page > 1 ? (
                <Link
                  href={buildHref({ page: page - 1 })}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-surface px-2.5 font-semibold text-ink hover:bg-surface-muted"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Prev
                </Link>
              ) : (
                <span className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-surface px-2.5 opacity-40">
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Prev
                </span>
              )}
              {page < totalPages ? (
                <Link
                  href={buildHref({ page: page + 1 })}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-surface px-2.5 font-semibold text-ink hover:bg-surface-muted"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              ) : (
                <span className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-surface px-2.5 opacity-40">
                  Next
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
