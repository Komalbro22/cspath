import Link from "next/link";
import { ChevronLeft, ChevronRight, History } from "lucide-react";
import { Breadcrumbs } from "@/components/admin/AdminPrimitives";
import { createClient } from "@/lib/supabase/server";
import { formatISTDateTime } from "@/lib/date";

type LogItem = {
  id: string;
  admin_id: string | null;
  admin_label: string;
  action: string;
  target_type: string;
  target_id: string | null;
  summary: string;
  created_at: string;
};

type LogListResponse = {
  items: LogItem[];
  total: number;
  page: number;
  page_size: number;
};

const ACTION_FILTERS = [
  { key: "all", label: "All actions" },
  { key: "approve_submission", label: "Approved submissions" },
  { key: "reject_submission", label: "Rejected submissions" },
  { key: "resolve_report_keep", label: "Reports kept" },
  { key: "resolve_report_remove", label: "Reports removed" },
  { key: "cleanup_orphan_files", label: "File cleanups" },
  { key: "block_user", label: "Blocked users" },
  { key: "unblock_user", label: "Unblocked users" },
  { key: "delete_course", label: "Deleted courses" },
  { key: "delete_paper", label: "Deleted papers" },
  { key: "delete_chapter", label: "Deleted chapters" },
  { key: "delete_attempt", label: "Deleted attempts" },
  { key: "delete_lecture", label: "Deleted lectures" },
  { key: "delete_note", label: "Deleted notes" },
];

const PAGE_SIZE = 30;

export default async function AdminLogsPage({
  searchParams,
}: {
  searchParams: Promise<{ action?: string; page?: string }>;
}) {
  const params = await searchParams;
  const action = ACTION_FILTERS.some((f) => f.key === params.action)
    ? (params.action as string)
    : "all";
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_list_logs", {
    p_action: action,
    p_page: page,
    p_page_size: PAGE_SIZE,
  });

  const payload = !error && data ? (data as unknown as LogListResponse) : null;
  const items = payload?.items ?? [];
  const total = payload?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const buildHref = (next: { action?: string; page?: number }) => {
    const sp = new URLSearchParams();
    const aVal = next.action ?? action;
    const pVal = next.page ?? 1;
    if (aVal && aVal !== "all") sp.set("action", aVal);
    if (pVal > 1) sp.set("page", String(pVal));
    const qs = sp.toString();
    return qs ? `/admin/logs?${qs}` : "/admin/logs";
  };

  return (
    <div className="space-y-6">
      <Breadcrumbs
        items={[
          { label: "Admin", href: "/admin" },
          { label: "Audit Log" },
        ]}
      />

      <div className="space-y-1">
        <h1 className="text-3xl font-bold text-ink">Audit Log</h1>
        <p className="text-sm text-ink-muted">
          Read-only record of blocks, unblocks, and deletions. Entries stay
          intact even if an account is later deleted.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-border bg-accent-soft p-4 text-sm text-ink"
        >
          Could not load audit log: <strong>{error.message}</strong>. Make sure{" "}
          <code className="break-all">20261231000200_admin_part1_users_analytics_logs.sql</code> has
          been run in Supabase SQL Editor.
        </div>
      )}

      {/* Action filters */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-border bg-surface p-3.5">
        {ACTION_FILTERS.map((f) => {
          const active = action === f.key;
          return (
            <Link
              key={f.key}
              href={buildHref({ action: f.key, page: 1 })}
              aria-current={active ? "page" : undefined}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                active
                  ? "bg-primary text-white"
                  : "border border-border bg-bg text-ink-muted hover:text-ink hover:bg-surface-muted"
              }`}
            >
              {f.label}
            </Link>
          );
        })}
      </div>

      {/* Log table */}
      <section className="overflow-hidden rounded-3xl border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border bg-surface-muted/60 px-6 py-3.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            Recorded events
          </p>
          <span className="text-xs font-semibold text-ink-muted tabular-nums">
            {total} {total === 1 ? "entry" : "entries"}
          </span>
        </div>

        {items.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-surface-muted text-ink-muted">
              <History className="h-5 w-5" aria-hidden="true" />
            </span>
            <p className="text-sm font-semibold text-ink">No log entries yet</p>
            <p className="text-xs text-ink-muted max-w-sm">
              Actions such as blocking a student or deleting content are
              recorded automatically here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-muted/30 text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  <th className="px-5 py-3">When (IST)</th>
                  <th className="px-4 py-3">Admin</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-5 py-3">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((log) => (
                  <tr key={log.id} className="hover:bg-surface-muted/30">
                    <td className="px-5 py-3.5 text-xs text-ink-muted whitespace-nowrap">
                      {formatISTDateTime(log.created_at)}
                    </td>
                    <td className="px-4 py-3.5 font-medium text-ink whitespace-nowrap">
                      {log.admin_label || "Admin"}
                      {!log.admin_id && (
                        <span className="ml-1.5 text-[11px] text-ink-muted">
                          (deleted)
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          log.action.startsWith("delete_") || log.action === "block_user"
                            ? "bg-danger-soft text-danger"
                            : "bg-primary-soft text-primary-text"
                        }`}
                      >
                        {log.action.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-ink">{log.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
