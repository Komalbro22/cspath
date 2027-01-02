import { redirect } from "next/navigation";
import {
  AuditLogClient,
  type ActorOption,
  type AuditLogEntry,
} from "@/components/admin/AuditLogClient";
import { isAuditAction, isAuditResourceType } from "@/lib/audit";
import { getDaysAgoInIST, getTodayInIST } from "@/lib/date";
import { getAuthContext } from "@/lib/supabase/queries";
import { createClient } from "@/lib/supabase/server";

const PAGE_SIZE = 50;

export default async function AdminAuditPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ctx = await getAuthContext();
  if (!ctx) redirect("/login?next=/admin/audit");
  if (ctx.profile.role !== "admin" || ctx.profile.is_blocked) {
    redirect("/admin/submissions");
  }

  const sp = await searchParams;
  const pick = (k: string) => (typeof sp[k] === "string" ? sp[k]!.trim() : "");

  const actorFilter = pick("actor");
  const actionFilter = pick("action");
  const resourceTypeFilter = pick("resource_type");
  const rangeFilter = pick("range") || "30d";
  const fromFilter = pick("from");
  const toFilter = pick("to");
  const searchFilter = pick("search").slice(0, 120);
  const page = Math.max(1, Number.parseInt(pick("page") || "1", 10) || 1);

  let fromIso: string | null = null;
  let toIso: string | null = null;

  if (rangeFilter === "today") {
    fromIso = `${getTodayInIST()}T00:00:00+05:30`;
  } else if (rangeFilter === "7d") {
    fromIso = `${getDaysAgoInIST(7)}T00:00:00+05:30`;
  } else if (rangeFilter === "30d") {
    fromIso = `${getDaysAgoInIST(30)}T00:00:00+05:30`;
  } else if (rangeFilter === "custom") {
    if (/^\d{4}-\d{2}-\d{2}$/.test(fromFilter)) {
      fromIso = `${fromFilter}T00:00:00+05:30`;
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(toFilter)) {
      toIso = `${toFilter}T23:59:59+05:30`;
    }
  }

  const supabase = await createClient();

  let tableReady = true;
  let rows: AuditLogEntry[] = [];
  let total = 0;
  let recordingSince: string | null = null;
  const actorCounts = new Map<string, { label: string; count: number }>();

  let query = supabase
    .from("audit_logs")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false });

  if (actorFilter.startsWith("key:")) {
    query = query.eq("actor_type", "api_key").eq("api_key_name", actorFilter.slice(4));
  } else if (actorFilter.startsWith("email:")) {
    query = query.eq("actor_email", actorFilter.slice(6));
  } else if (actorFilter === "type:system") {
    query = query.eq("actor_type", "system");
  }

  if (actionFilter && isAuditAction(actionFilter)) {
    query = query.eq("action", actionFilter);
  }
  if (resourceTypeFilter && isAuditResourceType(resourceTypeFilter)) {
    query = query.eq("resource_type", resourceTypeFilter);
  }
  if (fromIso) query = query.gte("created_at", fromIso);
  if (toIso) query = query.lte("created_at", toIso);
  if (searchFilter) {
    const safe = searchFilter.replace(/[,()%]/g, " ").trim();
    if (safe) query = query.ilike("resource_title", `%${safe}%`);
  }

  const rangeStart = (page - 1) * PAGE_SIZE;
  const rangeEnd = rangeStart + PAGE_SIZE - 1;

  const [listRes, earliestRes, summaryRes] = await Promise.all([
    query.range(rangeStart, rangeEnd),
    supabase
      .from("audit_logs")
      .select("created_at")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle(),
    (() => {
      let sq = supabase
        .from("audit_logs")
        .select("actor_type, actor_email, actor_name, api_key_name")
        .limit(2000);
      if (fromIso) sq = sq.gte("created_at", fromIso);
      if (toIso) sq = sq.lte("created_at", toIso);
      return sq;
    })(),
  ]);

  if (listRes.error) {
    if (listRes.error.code === "42P01" || listRes.error.message.includes("audit_logs")) {
      tableReady = false;
    }
  } else {
    rows = (listRes.data ?? []) as AuditLogEntry[];
    total = listRes.count ?? 0;
  }

  if (!earliestRes.error && earliestRes.data?.created_at) {
    recordingSince = earliestRes.data.created_at;
  }

  if (!summaryRes.error && summaryRes.data) {
    for (const r of summaryRes.data) {
      let key: string;
      let label: string;
      if (r.actor_type === "api_key") {
        const kn = r.api_key_name || "API Key";
        key = `key:${kn}`;
        label = `🤖 ${kn}`;
      } else if (r.actor_email) {
        key = `email:${r.actor_email}`;
        label =
          r.actor_name && r.actor_name !== r.actor_email
            ? `${r.actor_name} (${r.actor_email})`
            : r.actor_email;
      } else {
        key = `type:${r.actor_type}`;
        label = r.actor_name || r.actor_type;
      }
      const prev = actorCounts.get(key);
      if (prev) prev.count += 1;
      else actorCounts.set(key, { label, count: 1 });
    }
  }

  const actorOptions: ActorOption[] = Array.from(actorCounts.entries())
    .map(([value, meta]) => ({ value, label: meta.label, count: meta.count }))
    .sort((a, b) => b.count - a.count);

  const summaryChips = actorOptions.slice(0, 8);

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
          Admin · Accountability
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-ink">
          Audit Trail
        </h1>
        <p className="text-sm text-ink-muted">
          Complete history of who added, edited, published, approved, or deleted
          content across admins, moderators, and Muse AI API keys.
        </p>
      </header>

      <AuditLogClient
        rows={rows}
        total={total}
        page={page}
        pageSize={PAGE_SIZE}
        actorOptions={actorOptions}
        summaryChips={summaryChips}
        recordingSince={recordingSince}
        filters={{
          actor: actorFilter,
          action: actionFilter,
          resourceType: resourceTypeFilter,
          range: rangeFilter,
          from: fromFilter,
          to: toFilter,
          search: searchFilter,
        }}
        tableReady={tableReady}
      />
    </div>
  );
}
