import { Breadcrumbs } from "@/components/admin/AdminPrimitives";
import {
  AnalyticsClient,
  type AnalyticsPayload,
} from "@/components/admin/AnalyticsClient";
import { createClient } from "@/lib/supabase/server";
import { getDaysAgoInIST, getTodayInIST } from "@/lib/date";

function isIsoDate(value: string | undefined): value is string {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value));
}

export default async function AdminAnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const params = await searchParams;
  const todayIST = getTodayInIST();
  const to = isIsoDate(params.to) ? params.to : todayIST;
  const from = isIsoDate(params.from) ? params.from : getDaysAgoInIST(29);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_get_analytics", {
    p_from: from,
    p_to: to,
  });

  const presets = [
    { label: "7d", from: getDaysAgoInIST(6), to: todayIST },
    { label: "30d", from: getDaysAgoInIST(29), to: todayIST },
    { label: "90d", from: getDaysAgoInIST(89), to: todayIST },
  ];

  const payload = !error && data ? (data as unknown as AnalyticsPayload) : null;

  return (
    <div className="space-y-6">
      <Breadcrumbs
        items={[
          { label: "Admin", href: "/admin" },
          { label: "Analytics" },
        ]}
      />

      <div className="space-y-1">
        <h1 className="text-3xl font-bold text-ink">Analytics</h1>
        <p className="text-sm text-ink-muted">
          Real aggregate counts only, computed in India Standard Time. CSV
          exports exclude emails and personal identifiers.
        </p>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-2xl border border-border bg-accent-soft p-4 text-sm text-ink"
        >
          Could not load analytics: <strong>{error.message}</strong>. Make sure{" "}
          <code className="break-all">20261231000200_admin_part1_users_analytics_logs.sql</code> has
          been run in Supabase SQL Editor.
        </div>
      ) : payload ? (
        <AnalyticsClient data={payload} todayIST={todayIST} presets={presets} />
      ) : null}
    </div>
  );
}
