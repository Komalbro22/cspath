"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Download } from "lucide-react";
import { buildCsv } from "@/lib/csv";

export type AnalyticsDatum = { label: string; count: number };
export type SignupPoint = { day: string; count: number };

export type AnalyticsPayload = {
  range: { from: string; to: string };
  signups_over_time: SignupPoint[];
  by_course: AnalyticsDatum[];
  by_group: AnalyticsDatum[];
  by_elective: AnalyticsDatum[];
  by_attempt: AnalyticsDatum[];
  onboarding_funnel: {
    signed_up: number;
    chose_course: number;
    completed_onboarding: number;
  };
  submissions_by_status: AnalyticsDatum[];
};

function BarBreakdownCard({
  title,
  emptyMessage,
  rows,
}: {
  title: string;
  emptyMessage: string;
  rows: AnalyticsDatum[];
}) {
  const max = rows.reduce((acc, r) => Math.max(acc, r.count), 0);

  return (
    <section className="rounded-3xl border border-border bg-surface p-6 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-bold text-ink">{title}</h2>
        <span className="text-xs font-semibold text-ink-muted tabular-nums">
          {rows.reduce((sum, r) => sum + r.count, 0)} total
        </span>
      </div>

      {rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-ink-muted">{emptyMessage}</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((row) => {
            const pct = max > 0 ? Math.max(4, Math.round((row.count / max) * 100)) : 0;
            return (
              <li key={row.label} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-ink truncate" title={row.label}>
                    {row.label}
                  </span>
                  <span className="font-semibold text-ink-muted tabular-nums shrink-0">
                    {row.count}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-muted">
                  <div
                    className="h-full rounded-full bg-primary transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function AnalyticsClient({
  data,
  todayIST,
  presets,
}: {
  data: AnalyticsPayload;
  todayIST: string;
  presets: { label: string; from: string; to: string }[];
}) {
  const router = useRouter();
  const [from, setFrom] = useState(data.range.from);
  const [to, setTo] = useState(data.range.to);

  const applyRange = (nextFrom: string, nextTo: string) => {
    setFrom(nextFrom);
    setTo(nextTo);
    router.push(`/admin/analytics?from=${encodeURIComponent(nextFrom)}&to=${encodeURIComponent(nextTo)}`);
  };

  const handleExportCsv = () => {
    const rows: (string | number)[][] = [];

    for (const s of data.signups_over_time) {
      rows.push(["signups_over_time", s.day, s.count]);
    }
    rows.push(["onboarding_funnel", "Signed up", data.onboarding_funnel.signed_up]);
    rows.push(["onboarding_funnel", "Chose course", data.onboarding_funnel.chose_course]);
    rows.push(["onboarding_funnel", "Completed onboarding", data.onboarding_funnel.completed_onboarding]);
    for (const r of data.by_course) rows.push(["by_course", r.label, r.count]);
    for (const r of data.by_group) rows.push(["by_group", r.label, r.count]);
    for (const r of data.by_elective) rows.push(["by_elective", r.label, r.count]);
    for (const r of data.by_attempt) rows.push(["by_attempt", r.label, r.count]);
    for (const r of data.submissions_by_status) rows.push(["submissions_by_status", r.label, r.count]);

    const csv = buildCsv(["section", "label", "count"], rows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cspath-analytics-${data.range.from}-to-${data.range.to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalSignups = data.signups_over_time.reduce((sum, s) => sum + s.count, 0);
  const maxSignup = data.signups_over_time.reduce((acc, s) => Math.max(acc, s.count), 0);
  const funnelMax = Math.max(1, data.onboarding_funnel.signed_up);

  return (
    <div className="space-y-6">
      {/* Filter & CSV bar */}
      <div className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <label htmlFor="analytics-from" className="block text-xs font-semibold text-ink-muted">
              From (IST)
            </label>
            <input
              id="analytics-from"
              type="date"
              value={from}
              max={to}
              onChange={(e) => setFrom(e.target.value)}
              className="h-10 rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="analytics-to" className="block text-xs font-semibold text-ink-muted">
              To (IST)
            </label>
            <input
              id="analytics-to"
              type="date"
              value={to}
              min={from}
              max={todayIST}
              onChange={(e) => setTo(e.target.value)}
              className="h-10 rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink"
            />
          </div>
          <button
            type="button"
            onClick={() => applyRange(from, to)}
            className="inline-flex h-10 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover cursor-pointer"
          >
            Apply
          </button>
          <div className="flex flex-wrap gap-1.5">
            {presets.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => applyRange(p.from, p.to)}
                className="h-9 rounded-full border border-border bg-bg px-3 text-xs font-semibold text-ink-muted hover:text-ink hover:bg-surface-muted cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-border-strong bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-muted cursor-pointer"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Export CSV (no personal data)
        </button>
      </div>

      {/* Signups over time */}
      <section className="rounded-3xl border border-border bg-surface p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-ink">Signups over time</h2>
            <p className="text-xs text-ink-muted">
              Daily student signups in IST ({data.range.from} to {data.range.to}).
            </p>
          </div>
          <span className="font-display text-2xl font-bold tabular-nums text-ink">
            {totalSignups}
          </span>
        </div>

        {totalSignups === 0 ? (
          <p className="py-10 text-center text-sm text-ink-muted">
            No student signups recorded in this date range.
          </p>
        ) : (
          <div className="overflow-x-auto pb-2">
            <div
              className="flex h-44 items-end gap-1 min-w-[420px]"
              role="img"
              aria-label={`Bar chart showing ${totalSignups} total student signups across ${data.signups_over_time.length} days`}
            >
              {data.signups_over_time.map((point) => {
                const heightPct =
                  point.count > 0 && maxSignup > 0
                    ? Math.max(8, Math.round((point.count / maxSignup) * 100))
                    : 2;
                return (
                  <div
                    key={point.day}
                    className="group flex flex-1 flex-col items-center justify-end gap-1 h-full"
                    title={`${point.day}: ${point.count} signup${point.count === 1 ? "" : "s"}`}
                  >
                    <div
                      className={`w-full max-w-[20px] rounded-t-md transition-all ${
                        point.count > 0 ? "bg-primary" : "bg-surface-muted"
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="mt-2 flex items-center justify-between text-[11px] text-ink-muted tabular-nums">
              <span>{data.range.from}</span>
              <span>{data.range.to}</span>
            </div>
          </div>
        )}
      </section>

      {/* Onboarding drop-off funnel */}
      <section className="rounded-3xl border border-border bg-surface p-6 space-y-4">
        <h2 className="text-lg font-bold text-ink">Onboarding drop-off</h2>
        {data.onboarding_funnel.signed_up === 0 ? (
          <p className="py-6 text-center text-sm text-ink-muted">
            No students signed up in this date range yet.
          </p>
        ) : (
          <div className="space-y-3.5">
            {[
              { label: "Signed up", value: data.onboarding_funnel.signed_up, color: "bg-primary" },
              { label: "Chose a course", value: data.onboarding_funnel.chose_course, color: "bg-accent" },
              {
                label: "Completed onboarding",
                value: data.onboarding_funnel.completed_onboarding,
                color: "bg-success",
              },
            ].map((step) => {
              const pct = Math.round((step.value / funnelMax) * 100);
              return (
                <div key={step.label} className="space-y-1">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-semibold text-ink">{step.label}</span>
                    <span className="text-xs font-semibold text-ink-muted tabular-nums">
                      {step.value} ({pct}%)
                    </span>
                  </div>
                  <div className="h-3 w-full overflow-hidden rounded-full bg-surface-muted">
                    <div
                      className={`h-full rounded-full ${step.color}`}
                      style={{ width: `${step.value > 0 ? Math.max(4, pct) : 0}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Breakdowns */}
      <div className="grid gap-5 md:grid-cols-2">
        <BarBreakdownCard
          title="Students by course"
          emptyMessage="No student course selections in this range."
          rows={data.by_course}
        />
        <BarBreakdownCard
          title="Students by group"
          emptyMessage="No group selections recorded in this range."
          rows={data.by_group}
        />
        <BarBreakdownCard
          title="Students by elective"
          emptyMessage="No elective selections recorded in this range."
          rows={data.by_elective}
        />
        <BarBreakdownCard
          title="Students by exam attempt"
          emptyMessage="No attempt selections recorded in this range."
          rows={data.by_attempt}
        />
      </div>

      <BarBreakdownCard
        title="Submissions by status"
        emptyMessage="No submissions recorded in this date range."
        rows={data.submissions_by_status}
      />
    </div>
  );
}
