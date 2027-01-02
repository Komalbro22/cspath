"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Download, Search, X } from "lucide-react";
import {
  AUDIT_ACTIONS,
  AUDIT_RESOURCE_TYPES,
  formatAuditActorLabel,
  summarizeAuditChanges,
} from "@/lib/audit";
import { buildCsv } from "@/lib/csv";
import { formatISTDateTime } from "@/lib/date";

export interface AuditLogEntry {
  id: string;
  created_at: string;
  actor_type: string;
  actor_id: string | null;
  actor_email: string | null;
  actor_name: string | null;
  api_key_id: string | null;
  api_key_name: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  resource_title: string | null;
  changes: unknown;
  ip_address: string | null;
  user_agent: string | null;
}

export interface ActorOption {
  value: string;
  label: string;
  count: number;
}

const ACTION_BADGE_CLASSES: Record<string, string> = {
  create: "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800/70",
  publish: "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800/70",
  approve: "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800/70",
  update: "bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-200 dark:border-sky-800/70",
  unpublish: "bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800/70",
  role_change: "bg-violet-50 text-violet-900 border-violet-200 dark:bg-violet-950/60 dark:text-violet-200 dark:border-violet-800/70",
  delete: "bg-red-50 text-red-800 border-red-200 dark:bg-red-950/60 dark:text-red-200 dark:border-red-800/70",
  reject: "bg-red-50 text-red-800 border-red-200 dark:bg-red-950/60 dark:text-red-200 dark:border-red-800/70",
  login: "bg-surface-muted text-ink-muted border-border",
  other: "bg-surface-muted text-ink-muted border-border",
};

export function AuditLogClient({
  rows,
  total,
  page,
  pageSize,
  actorOptions,
  summaryChips,
  recordingSince,
  filters,
  tableReady,
}: {
  rows: AuditLogEntry[];
  total: number;
  page: number;
  pageSize: number;
  actorOptions: ActorOption[];
  summaryChips: ActorOption[];
  recordingSince: string | null;
  filters: {
    actor: string;
    action: string;
    resourceType: string;
    range: string;
    from: string;
    to: string;
    search: string;
  };
  tableReady: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [selectedRow, setSelectedRow] = useState<AuditLogEntry | null>(null);
  const [searchInput, setSearchInput] = useState(filters.search);
  const [fromInput, setFromInput] = useState(filters.from);
  const [toInput, setToInput] = useState(filters.to);

  const pushFilter = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(updates)) {
      if (v && v.trim()) next.set(k, v.trim());
      else next.delete(k);
    }
    if (!("page" in updates)) {
      next.delete("page");
    }
    router.push(`/admin/audit?${next.toString()}`);
  };

  const handleExportCsv = () => {
    const headers = [
      "Time (IST)",
      "Actor Type",
      "Actor",
      "Email",
      "API Key Name",
      "Action",
      "Resource Type",
      "Resource ID",
      "Resource Title",
      "Changes Summary",
      "IP Address",
    ];
    const csvRows = rows.map((r) => [
      formatISTDateTime(r.created_at),
      r.actor_type,
      formatAuditActorLabel(r),
      r.actor_email ?? "",
      r.api_key_name ?? "",
      r.action,
      r.resource_type,
      r.resource_id ?? "",
      r.resource_title ?? "",
      summarizeAuditChanges(r.action, r.changes),
      r.ip_address ?? "",
    ]);
    const csv = buildCsv(headers, csvRows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cspath-audit-page-${page}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-6">
      {!tableReady && (
        <div
          role="alert"
          className="rounded-2xl border border-border bg-accent-soft px-4 py-3 text-xs font-medium text-ink"
        >
          Run <code>supabase/migrations/20270102000100_lecture_notes_and_audit_logs.sql</code> in
          Supabase SQL Editor to enable the append-only audit trail.
        </div>
      )}

      {/* Recording banner + CSV export */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-ink-muted">
          {recordingSince
            ? `Recording since ${formatISTDateTime(recordingSince)} IST · Read-only append-only log (no edit or delete)`
            : "No events recorded yet. Logging starts automatically when migrations are live."}
        </p>
        <button
          type="button"
          onClick={handleExportCsv}
          disabled={rows.length === 0}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border-strong bg-surface px-3 text-xs font-semibold text-ink hover:bg-surface-muted disabled:opacity-50 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Export CSV
        </button>
      </div>

      {/* Summary chips by person / AI key */}
      {summaryChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {summaryChips.map((chip) => {
            const active = filters.actor === chip.value;
            return (
              <button
                key={chip.value}
                type="button"
                onClick={() =>
                  pushFilter({ actor: active ? null : chip.value })
                }
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? "border-primary bg-primary-soft text-primary-text"
                    : "border-border bg-surface text-ink hover:bg-surface-muted"
                }`}
              >
                <span>{chip.label}</span>
                <span className="rounded-full bg-bg px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-ink-muted">
                  {chip.count}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Filters bar */}
      <div className="rounded-3xl border border-border bg-surface p-4 space-y-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="space-y-1 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            <span>Person / AI key</span>
            <select
              value={filters.actor}
              onChange={(e) => pushFilter({ actor: e.target.value || null })}
              className="h-10 w-full rounded-xl border border-border-strong bg-bg px-3 text-xs font-normal text-ink"
            >
              <option value="">All actors</option>
              {actorOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label} ({opt.count})
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            <span>Action</span>
            <select
              value={filters.action}
              onChange={(e) => pushFilter({ action: e.target.value || null })}
              className="h-10 w-full rounded-xl border border-border-strong bg-bg px-3 text-xs font-normal text-ink"
            >
              <option value="">All actions</option>
              {AUDIT_ACTIONS.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            <span>Resource type</span>
            <select
              value={filters.resourceType}
              onChange={(e) => pushFilter({ resource_type: e.target.value || null })}
              className="h-10 w-full rounded-xl border border-border-strong bg-bg px-3 text-xs font-normal text-ink"
            >
              <option value="">All resources</option>
              {AUDIT_RESOURCE_TYPES.map((rt) => (
                <option key={rt} value={rt}>
                  {rt}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            <span>Date range</span>
            <select
              value={filters.range}
              onChange={(e) => {
                const v = e.target.value;
                if (v === "custom") pushFilter({ range: "custom" });
                else pushFilter({ range: v, from: null, to: null });
              }}
              className="h-10 w-full rounded-xl border border-border-strong bg-bg px-3 text-xs font-normal text-ink"
            >
              <option value="today">Today</option>
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="all">All time</option>
              <option value="custom">Custom range</option>
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-end gap-2">
          {filters.range === "custom" && (
            <>
              <label className="space-y-1 text-[11px] font-semibold text-ink-muted">
                <span>From</span>
                <input
                  type="date"
                  value={fromInput}
                  onChange={(e) => setFromInput(e.target.value)}
                  className="h-9 rounded-xl border border-border-strong bg-bg px-2.5 text-xs text-ink"
                />
              </label>
              <label className="space-y-1 text-[11px] font-semibold text-ink-muted">
                <span>To</span>
                <input
                  type="date"
                  value={toInput}
                  onChange={(e) => setToInput(e.target.value)}
                  className="h-9 rounded-xl border border-border-strong bg-bg px-2.5 text-xs text-ink"
                />
              </label>
              <button
                type="button"
                onClick={() => pushFilter({ range: "custom", from: fromInput, to: toInput })}
                className="h-9 rounded-xl bg-primary px-3 text-xs font-semibold text-white hover:bg-primary-hover cursor-pointer"
              >
                Apply dates
              </button>
            </>
          )}

          <form
            className="flex flex-1 items-center gap-2 min-w-[200px]"
            onSubmit={(e) => {
              e.preventDefault();
              pushFilter({ search: searchInput });
            }}
          >
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search by resource title…"
                className="h-9 w-full rounded-xl border border-border-strong bg-bg pl-8 pr-3 text-xs text-ink"
              />
            </div>
            <button
              type="submit"
              className="h-9 rounded-xl bg-surface-muted px-3 text-xs font-semibold text-ink hover:bg-border cursor-pointer"
            >
              Search
            </button>
          </form>

          {(filters.actor ||
            filters.action ||
            filters.resourceType ||
            filters.search ||
            filters.range !== "30d") && (
            <button
              type="button"
              onClick={() => {
                setSearchInput("");
                router.push("/admin/audit");
              }}
              className="h-9 rounded-xl px-2.5 text-xs font-semibold text-primary-text hover:underline cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <section className="overflow-hidden rounded-3xl border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border bg-surface-muted/60 px-5 py-3.5">
          <p className="text-sm font-bold text-ink">Audit events</p>
          <span className="text-xs font-semibold text-ink-muted tabular-nums">
            {total} total · Page {page} of {totalPages}
          </span>
        </div>

        {rows.length === 0 ? (
          <p className="p-6 text-sm text-ink-muted">
            No audit events match these filters.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead className="border-b border-border bg-bg text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <tr>
                  <th className="px-4 py-3">Time (IST)</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Resource</th>
                  <th className="px-4 py-3">Changed fields</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((row) => {
                  const badgeClass =
                    ACTION_BADGE_CLASSES[row.action] ?? ACTION_BADGE_CLASSES.other;
                  const summary = summarizeAuditChanges(row.action, row.changes);
                  return (
                    <tr
                      key={row.id}
                      onClick={() => setSelectedRow(row)}
                      className="cursor-pointer transition-colors hover:bg-surface-muted/70"
                    >
                      <td className="px-4 py-3 whitespace-nowrap text-ink-muted tabular-nums">
                        {formatISTDateTime(row.created_at)}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-ink">
                          {row.actor_type === "api_key"
                            ? `🤖 ${row.api_key_name || "API Key"}`
                            : row.actor_name || row.actor_email || row.actor_type}
                        </p>
                        <p className="text-[11px] text-ink-muted">
                          {row.actor_type === "api_key"
                            ? `API key: ${row.api_key_name || row.api_key_id || "unknown"}`
                            : row.actor_email || row.actor_type}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badgeClass}`}
                        >
                          {row.action}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] text-ink-muted mr-1.5">
                          {row.resource_type}
                        </span>
                        <span className="font-semibold text-ink">
                          {row.resource_title || row.resource_id || "—"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-ink-muted max-w-[220px] truncate">
                        {summary || "Click to inspect"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-border bg-bg px-5 py-3 text-xs">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => pushFilter({ page: String(page - 1) })}
              className="rounded-lg border border-border-strong bg-surface px-3 py-1.5 font-semibold text-ink hover:bg-surface-muted disabled:opacity-40 cursor-pointer"
            >
              Previous
            </button>
            <span className="text-ink-muted tabular-nums">
              Page {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => pushFilter({ page: String(page + 1) })}
              className="rounded-lg border border-border-strong bg-surface px-3 py-1.5 font-semibold text-ink hover:bg-surface-muted disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        )}
      </section>

      {/* Detail drawer */}
      {selectedRow && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/40"
          role="dialog"
          aria-modal="true"
          aria-label="Audit event details"
          onClick={() => setSelectedRow(null)}
        >
          <div
            className="h-full w-full max-w-lg overflow-y-auto border-l border-border bg-surface p-6 shadow-xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  Audit Event Detail
                </p>
                <h2 className="text-lg font-bold text-ink">
                  {selectedRow.action} · {selectedRow.resource_type}
                </h2>
                <p className="text-sm text-ink-muted">
                  {selectedRow.resource_title || selectedRow.resource_id || "—"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRow(null)}
                aria-label="Close detail drawer"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-bg text-ink hover:bg-surface-muted cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <dl className="grid grid-cols-1 gap-2 rounded-2xl border border-border bg-bg p-4 text-xs sm:grid-cols-2">
              <div>
                <dt className="font-semibold text-ink-muted">Timestamp (IST)</dt>
                <dd className="text-ink tabular-nums">
                  {formatISTDateTime(selectedRow.created_at)}
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-ink-muted">Actor</dt>
                <dd className="text-ink font-semibold">
                  {formatAuditActorLabel(selectedRow)}
                </dd>
              </div>
              {selectedRow.actor_email && (
                <div>
                  <dt className="font-semibold text-ink-muted">Email</dt>
                  <dd className="text-ink break-all">{selectedRow.actor_email}</dd>
                </div>
              )}
              {selectedRow.api_key_name && (
                <div>
                  <dt className="font-semibold text-ink-muted">API Key Name</dt>
                  <dd className="text-ink">{selectedRow.api_key_name}</dd>
                </div>
              )}
              <div>
                <dt className="font-semibold text-ink-muted">Resource ID</dt>
                <dd className="font-mono text-[11px] text-ink break-all">
                  {selectedRow.resource_id || "—"}
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-ink-muted">IP Address</dt>
                <dd className="font-mono text-[11px] text-ink">
                  {selectedRow.ip_address || "—"}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="font-semibold text-ink-muted">User Agent</dt>
                <dd className="break-all text-[11px] text-ink-muted">
                  {selectedRow.user_agent || "—"}
                </dd>
              </div>
            </dl>

            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                Changes (old → new)
              </p>
              <pre className="max-h-[420px] overflow-auto rounded-2xl border border-border bg-bg p-4 font-mono text-[11px] leading-relaxed text-ink">
                {JSON.stringify(selectedRow.changes ?? {}, null, 2)}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
