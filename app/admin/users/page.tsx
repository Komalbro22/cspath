import Link from "next/link";
import { ChevronLeft, ChevronRight, Search, Users } from "lucide-react";
import { Breadcrumbs } from "@/components/admin/AdminPrimitives";
import { RoleBadge } from "@/components/ContributorBadge";
import type { AppRole } from "@/lib/contributions";
import { createClient } from "@/lib/supabase/server";
import { formatISTDate, formatISTDateTime } from "@/lib/date";

type UserListItem = {
  id: string;
  full_name: string;
  email: string;
  role: AppRole;
  onboarding_completed: boolean;
  is_blocked: boolean;
  blocked_at: string | null;
  created_at: string;
  last_active_at: string | null;
  course_name: string | null;
  attempt_label: string | null;
};

type UserListResponse = {
  items: UserListItem[];
  total: number;
  page: number;
  page_size: number;
};

const FILTERS = [
  { key: "all", label: "All students" },
  { key: "new_7d", label: "New (7d)" },
  { key: "active_7d", label: "Active (7d)" },
  { key: "active_30d", label: "Active (30d)" },
  { key: "onboarded", label: "Onboarded" },
  { key: "not_onboarded", label: "Pending setup" },
  { key: "blocked", label: "Suspended" },
  { key: "contributors", label: "Contributors" },
  { key: "top_contributors", label: "Top Contributors" },
  { key: "moderators", label: "Moderators" },
  { key: "admins", label: "Admins" },
];

const PAGE_SIZE = 20;

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; filter?: string; page?: string }>;
}) {
  const params = await searchParams;
  const search = (params.q ?? "").trim();
  const filter = FILTERS.some((f) => f.key === params.filter)
    ? (params.filter as string)
    : "all";
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_list_users", {
    p_search: search,
    p_filter: filter,
    p_page: page,
    p_page_size: PAGE_SIZE,
  });

  const payload = !error && data ? (data as unknown as UserListResponse) : null;
  const items = payload?.items ?? [];
  const total = payload?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const buildHref = (next: { q?: string; filter?: string; page?: number }) => {
    const sp = new URLSearchParams();
    const qVal = next.q ?? search;
    const fVal = next.filter ?? filter;
    const pVal = next.page ?? 1;
    if (qVal) sp.set("q", qVal);
    if (fVal && fVal !== "all") sp.set("filter", fVal);
    if (pVal > 1) sp.set("page", String(pVal));
    const qs = sp.toString();
    return qs ? `/admin/users?${qs}` : "/admin/users";
  };

  return (
    <div className="space-y-6">
      <Breadcrumbs
        items={[
          { label: "Admin", href: "/admin" },
          { label: "Users" },
        ]}
      />

      <div className="space-y-1">
        <h1 className="text-3xl font-bold text-ink">Users</h1>
        <p className="text-sm text-ink-muted">
          Emails are visible to admins only. Grant or revoke contributor and
          moderator roles on each user&apos;s detail page (logged in Audit Log).
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-border bg-accent-soft p-4 text-sm text-ink"
        >
          Could not load users: <strong>{error.message}</strong>. Make sure{" "}
          <code className="break-all">20261231000200_admin_part1_users_analytics_logs.sql</code> has
          been run in Supabase SQL Editor.
        </div>
      )}

      {/* Search + filter pills */}
      <div className="space-y-4 rounded-2xl border border-border bg-surface p-4">
        <form action="/admin/users" method="get" className="flex flex-wrap gap-2">
          {filter !== "all" && (
            <input type="hidden" name="filter" value={filter} />
          )}
          <div className="relative flex-1 min-w-[220px]">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              name="q"
              defaultValue={search}
              placeholder="Search by name, email, or course..."
              aria-label="Search users"
              className="h-10 w-full rounded-xl border border-border-strong bg-bg pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted"
            />
          </div>
          <button
            type="submit"
            className="inline-flex h-10 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover cursor-pointer"
          >
            Search
          </button>
          {search && (
            <Link
              href={buildHref({ q: "", page: 1 })}
              className="inline-flex h-10 items-center justify-center rounded-xl border border-border bg-surface-muted px-4 text-sm font-semibold text-ink hover:bg-border"
            >
              Clear
            </Link>
          )}
        </form>

        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => {
            const active = filter === f.key;
            return (
              <Link
                key={f.key}
                href={buildHref({ filter: f.key, page: 1 })}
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
      </div>

      {/* Table */}
      <section className="overflow-hidden rounded-3xl border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border bg-surface-muted/60 px-6 py-3.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            {FILTERS.find((f) => f.key === filter)?.label ?? "Users"}
          </p>
          <span className="text-xs font-semibold text-ink-muted tabular-nums">
            {total} {total === 1 ? "account" : "accounts"}
          </span>
        </div>

        {items.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-surface-muted text-ink-muted">
              <Users className="h-5 w-5" aria-hidden="true" />
            </span>
            <p className="text-sm font-semibold text-ink">No matching users</p>
            <p className="text-xs text-ink-muted max-w-sm">
              {search
                ? "Try clearing your search or picking another filter."
                : "Accounts appear here as soon as students sign up."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-muted/30 text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  <th className="px-5 py-3">Name &amp; email</th>
                  <th className="px-4 py-3">Course</th>
                  <th className="px-4 py-3">Attempt</th>
                  <th className="px-4 py-3">Joined (IST)</th>
                  <th className="px-4 py-3">Last active</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((u) => (
                  <tr key={u.id} className="hover:bg-surface-muted/30">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-ink">
                        {u.full_name || "No name yet"}
                      </p>
                      <p className="text-xs text-ink-muted">{u.email}</p>
                    </td>
                    <td className="px-4 py-3.5 text-ink">
                      {u.course_name ?? (
                        <span className="text-ink-muted">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-ink">
                      {u.attempt_label ?? (
                        <span className="text-ink-muted">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-ink-muted whitespace-nowrap">
                      {formatISTDate(u.created_at)}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-ink-muted whitespace-nowrap">
                      {formatISTDateTime(u.last_active_at)}
                    </td>
                    <td className="px-4 py-3.5">
                      {u.is_blocked ? (
                        <span className="inline-flex rounded-full bg-danger-soft px-2.5 py-0.5 text-xs font-semibold text-danger">
                          Suspended
                        </span>
                      ) : u.role !== "student" ? (
                        <RoleBadge role={u.role} />
                      ) : u.onboarding_completed ? (
                        <span className="inline-flex rounded-full bg-success-soft px-2.5 py-0.5 text-xs font-semibold text-success-text">
                          Active
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-accent-text">
                          Setup pending
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <Link
                        href={`/admin/users/${u.id}`}
                        className="inline-flex h-8 items-center rounded-lg border border-border-strong bg-bg px-3 text-xs font-semibold text-ink hover:bg-surface-muted"
                      >
                        View
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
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
