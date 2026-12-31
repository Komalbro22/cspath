import Link from "next/link";
import { ChevronLeft, ChevronRight, Flag } from "lucide-react";
import { Breadcrumbs } from "@/components/admin/AdminPrimitives";
import { ReportResolveControls } from "@/components/admin/ReportResolveControls";
import { createClient } from "@/lib/supabase/server";
import { formatISTDateTime } from "@/lib/date";

type AdminReportItem = {
  id: string;
  item_type: "note" | "lecture" | "submission";
  item_id: string;
  kind: "copyright" | "error" | "spam" | "other";
  details: string;
  status: "open" | "resolved_kept" | "resolved_removed";
  resolution_note: string | null;
  resolved_at: string | null;
  created_at: string;
  reporter_label: string;
  reporter_email: string | null;
  item_title: string | null;
  chapter_id: string | null;
  is_hidden: boolean;
  auto_hide_disabled: boolean;
};

type ResponsePayload = {
  items: AdminReportItem[];
  total: number;
  page: number;
  page_size: number;
};

const STATUS_TABS = [
  { key: "open", label: "Open" },
  { key: "resolved_kept", label: "Kept / restored" },
  { key: "resolved_removed", label: "Removed" },
  { key: "all", label: "All" },
];

const KIND_FILTERS = [
  { key: "all", label: "All kinds" },
  { key: "copyright", label: "Copyright" },
  { key: "error", label: "Error / broken link" },
  { key: "spam", label: "Spam" },
  { key: "other", label: "Other" },
];

const PAGE_SIZE = 25;

export default async function AdminReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; kind?: string; page?: string }>;
}) {
  const params = await searchParams;
  const status = STATUS_TABS.some((t) => t.key === params.status)
    ? (params.status as string)
    : "open";
  const kind = KIND_FILTERS.some((k) => k.key === params.kind)
    ? (params.kind as string)
    : "all";
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_list_reports", {
    p_status: status,
    p_kind: kind,
    p_page: page,
    p_page_size: PAGE_SIZE,
  });

  const payload = !error && data ? (data as unknown as ResponsePayload) : null;
  const items = payload?.items ?? [];
  const total = payload?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const buildHref = (next: { status?: string; kind?: string; page?: number }) => {
    const sp = new URLSearchParams();
    const sVal = next.status ?? status;
    const kVal = next.kind ?? kind;
    const pVal = next.page ?? 1;
    if (sVal && sVal !== "open") sp.set("status", sVal);
    if (kVal && kVal !== "all") sp.set("kind", kVal);
    if (pVal > 1) sp.set("page", String(pVal));
    const qs = sp.toString();
    return qs ? `/admin/reports?${qs}` : "/admin/reports";
  };

  return (
    <div className="space-y-6">
      <Breadcrumbs
        items={[
          { label: "Admin", href: "/admin" },
          { label: "Reports" },
        ]}
      />

      <div className="space-y-1">
        <h1 className="text-3xl font-bold text-ink">Reports</h1>
        <p className="text-sm text-ink-muted">
          Copyright reports hide items automatically until reviewed. Restoring an
          item (&ldquo;Keep &amp; restore&rdquo;) prevents repeat student reports
          from auto-hiding it again.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-border bg-accent-soft p-4 text-sm text-ink"
        >
          Could not load reports: <strong>{error.message}</strong>. Make sure{" "}
          <code className="break-all">
            20261231000300_admin_part2_submissions_reports.sql
          </code>{" "}
          has been run in Supabase SQL Editor.
        </div>
      )}

      {/* Filters */}
      <div className="space-y-3 rounded-2xl border border-border bg-surface p-3.5">
        <div className="flex flex-wrap gap-1.5">
          {STATUS_TABS.map((t) => {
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
        <div className="flex flex-wrap gap-1.5">
          {KIND_FILTERS.map((k) => {
            const active = kind === k.key;
            return (
              <Link
                key={k.key}
                href={buildHref({ kind: k.key, page: 1 })}
                className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                  active
                    ? "bg-accent-soft text-accent-text border border-accent/40"
                    : "border border-border bg-bg text-ink-muted hover:text-ink"
                }`}
              >
                {k.label}
              </Link>
            );
          })}
        </div>
      </div>

      <section className="overflow-hidden rounded-3xl border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border bg-surface-muted/60 px-6 py-3.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            {STATUS_TABS.find((t) => t.key === status)?.label ?? "Reports"}
          </p>
          <span className="text-xs font-semibold text-ink-muted tabular-nums">
            {total} {total === 1 ? "report" : "reports"}
          </span>
        </div>

        {items.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-surface-muted text-ink-muted">
              <Flag className="h-5 w-5" aria-hidden="true" />
            </span>
            <p className="text-sm font-semibold text-ink">No matching reports</p>
            <p className="text-xs text-ink-muted">
              Student reports on lectures, notes, and community submissions will
              appear here.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {items.map((rep) => (
              <li
                key={rep.id}
                className="flex flex-col gap-4 px-6 py-5 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                        rep.kind === "copyright"
                          ? "bg-danger-soft text-danger"
                          : "bg-surface-muted text-ink-muted"
                      }`}
                    >
                      {rep.kind}
                    </span>
                    <span className="text-xs font-semibold uppercase text-ink-muted">
                      {rep.item_type}
                    </span>
                    {rep.is_hidden && (
                      <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent-text">
                        Currently hidden
                      </span>
                    )}
                    {rep.auto_hide_disabled && (
                      <span className="rounded-full bg-success-soft px-2 py-0.5 text-[11px] font-semibold text-success-text">
                        Restored (auto-hide off)
                      </span>
                    )}
                  </div>
                  <p className="text-base font-bold text-ink">
                    {rep.item_title ?? "(Deleted item)"}
                  </p>
                  {rep.chapter_id && (
                    <Link
                      href={`/chapters/${rep.chapter_id}`}
                      className="inline-block text-xs font-semibold text-primary-text hover:underline"
                    >
                      Open chapter page →
                    </Link>
                  )}
                  {rep.details && (
                    <p className="rounded-xl bg-bg border border-border px-3 py-2 text-sm text-ink">
                      {rep.details}
                    </p>
                  )}
                  <p className="text-xs text-ink-muted">
                    Reported by {rep.reporter_label}
                    {rep.reporter_email ? ` (${rep.reporter_email})` : ""} ·{" "}
                    {formatISTDateTime(rep.created_at)}
                  </p>
                  {rep.resolution_note && (
                    <p className="text-xs text-ink-muted">
                      <strong>Admin note:</strong> {rep.resolution_note}
                    </p>
                  )}
                </div>

                <div className="shrink-0">
                  <ReportResolveControls
                    reportId={rep.id}
                    itemLabel={rep.item_title ?? rep.item_type}
                    currentStatus={rep.status}
                  />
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
