import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Award, Sparkles, Trophy } from "lucide-react";
import { ContributorBadge, RoleBadge } from "@/components/ContributorBadge";
import { Badge, Container, PageHeader } from "@/components/ui/Primitives";
import { BADGE_TIERS, POINT_VALUES } from "@/lib/contributions";
import { siteConfig } from "@/lib/siteConfig";
import { createPublicClient } from "@/lib/supabase/publicClient";
import { hasSupabaseEnv } from "@/lib/supabase/config";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Top Contributors",
  description:
    "CS Path community leaderboard celebrating students who share the best lectures, notes, and helpful corrections across CSEET, Executive, and Professional.",
  alternates: { canonical: `${siteConfig.url}/contributors` },
};

type LeaderboardEntry = {
  rank: number;
  user_id: string;
  display_name: string;
  points: number;
  approved_count: number;
  badge: string;
  role: string;
};

export default async function ContributorsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const params = await searchParams;
  const tab = params.tab === "month" ? "month" : "all_time";

  let entries: LeaderboardEntry[] = [];
  let migrationPending = false;

  if (hasSupabaseEnv()) {
    try {
      const supabase = createPublicClient();
      const { data, error } = await supabase.rpc("get_contributors_leaderboard", {
        p_period: tab,
      });
      if (error) {
        migrationPending = true;
      } else {
        entries = (data ?? []).map((r) => ({
          rank: Number(r.rank),
          user_id: String(r.user_id),
          display_name: String(r.display_name || "CS Student"),
          points: Number(r.points ?? 0),
          approved_count: Number(r.approved_count ?? 0),
          badge: String(r.badge || "none"),
          role: String(r.role || "student"),
        }));
      }
    } catch {
      migrationPending = true;
    }
  }

  const hallOfFame = entries.filter(
    (e) => e.badge === "platinum" || e.badge === "gold" || e.role === "top_contributor"
  );

  return (
    <>
      <PageHeader
        eyebrow="Community Hall of Fame"
        title="Top Contributors"
        description="Celebrating the CS students who suggest the best lectures, share original notes, and keep study resources accurate. Display names only — emails are never shown publicly."
      />

      <Container className="py-10 md:py-14 space-y-8">
        {/* Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="inline-flex rounded-2xl border border-border bg-surface p-1.5 gap-1">
            <Link
              href="/contributors"
              aria-current={tab === "all_time" ? "page" : undefined}
              className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                tab === "all_time"
                  ? "bg-primary text-white"
                  : "text-ink-muted hover:text-ink hover:bg-surface-muted"
              }`}
            >
              Top 50 All-Time
            </Link>
            <Link
              href="/contributors?tab=month"
              aria-current={tab === "month" ? "page" : undefined}
              className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                tab === "month"
                  ? "bg-primary text-white"
                  : "text-ink-muted hover:text-ink hover:bg-surface-muted"
              }`}
            >
              Top 10 This Month
            </Link>
          </div>

          <Link
            href="/contribute"
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover"
          >
            Contribute &amp; earn points
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        {/* Points & Badges Guide */}
        <div className="grid gap-4 md:grid-cols-2">
          <section className="rounded-3xl border border-border bg-surface p-5 space-y-3">
            <h2 className="flex items-center gap-2 text-base font-bold text-ink">
              <Sparkles className="h-4 w-4 text-primary-text" aria-hidden="true" />
              How to earn points
            </h2>
            <ul className="grid gap-2 text-xs text-ink-muted sm:grid-cols-2">
              <li className="rounded-xl border border-border bg-bg px-3 py-2">
                <strong className="text-ink">+{POINT_VALUES.approved_lecture} pts</strong> · Approved lecture suggestion
              </li>
              <li className="rounded-xl border border-border bg-bg px-3 py-2">
                <strong className="text-ink">+{POINT_VALUES.approved_notes} pts</strong> · Approved notes / PDF link
              </li>
              <li className="rounded-xl border border-border bg-bg px-3 py-2">
                <strong className="text-ink">+{POINT_VALUES.helpful_report} pts</strong> · Helpful report confirmed
              </li>
              <li className="rounded-xl border border-border bg-bg px-3 py-2">
                <strong className="text-ink">+{POINT_VALUES.first_approved_bonus} pts</strong> · First approved bonus
              </li>
            </ul>
          </section>

          <section className="rounded-3xl border border-border bg-surface p-5 space-y-3">
            <h2 className="flex items-center gap-2 text-base font-bold text-ink">
              <Award className="h-4 w-4 text-primary-text" aria-hidden="true" />
              Badge milestones
            </h2>
            <div className="flex flex-wrap gap-2">
              {BADGE_TIERS.slice()
                .reverse()
                .map((tier) => (
                  <div
                    key={tier.key}
                    className="inline-flex items-center gap-2 rounded-xl border border-border bg-bg px-3 py-2 text-xs"
                  >
                    <ContributorBadge badge={tier.key} />
                    <span className="font-semibold text-ink tabular-nums">
                      {tier.minPoints}+ pts
                    </span>
                  </div>
                ))}
            </div>
          </section>
        </div>

        {/* Hall of Fame highlights */}
        {hallOfFame.length > 0 && (
          <section className="rounded-3xl border border-primary/25 bg-primary-soft/20 p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Trophy className="h-5 w-5 text-accent-text" aria-hidden="true" />
              <h2 className="text-lg font-bold text-ink">Hall of Fame</h2>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {hallOfFame.slice(0, 6).map((person) => (
                <div
                  key={person.user_id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-4"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="truncate font-bold text-ink">
                      {person.display_name}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <ContributorBadge badge={person.badge} />
                      <RoleBadge role={person.role} />
                    </div>
                  </div>
                  <Badge tone="primary">{person.points} pts</Badge>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Leaderboard table */}
        <section className="overflow-hidden rounded-3xl border border-border bg-surface">
          <div className="flex items-center justify-between border-b border-border bg-surface-muted/60 px-6 py-4">
            <h2 className="text-base font-bold text-ink">
              {tab === "month" ? "This month (IST)" : "All-time leaderboard"}
            </h2>
            <span className="text-xs font-semibold text-ink-muted tabular-nums">
              {entries.length} {entries.length === 1 ? "contributor" : "contributors"}
            </span>
          </div>

          {migrationPending ? (
            <div className="p-8 text-center text-sm text-ink-muted">
              Leaderboard setup is pending. Run the PR B migration in Supabase to
              activate contributor points and rankings.
            </div>
          ) : entries.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-muted text-ink-muted">
                <Trophy className="h-6 w-6" aria-hidden="true" />
              </span>
              <h3 className="text-lg font-bold text-ink">
                No ranked contributors {tab === "month" ? "this month " : ""}yet
              </h3>
              <p className="mx-auto max-w-md text-sm text-ink-muted">
                Be the first to claim #1 — suggest a helpful YouTube lecture on
                any chapter page or upload notes from /contribute.
              </p>
              <Link
                href="/courses"
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-white hover:bg-primary-hover"
              >
                Browse chapters
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[540px] text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-bg text-xs font-semibold uppercase tracking-wider text-ink-muted">
                    <th className="px-6 py-3 w-16">Rank</th>
                    <th className="px-4 py-3">Contributor</th>
                    <th className="px-4 py-3">Badge</th>
                    <th className="px-4 py-3 text-right">Approved</th>
                    <th className="px-6 py-3 text-right">Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {entries.map((e) => (
                    <tr key={e.user_id} className="hover:bg-surface-muted/35">
                      <td className="px-6 py-4 font-display font-bold text-ink tabular-nums">
                        #{e.rank}
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-ink">
                            {e.display_name}
                          </span>
                          <RoleBadge role={e.role} />
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <ContributorBadge badge={e.badge} />
                      </td>
                      <td className="px-4 py-4 text-right text-ink-muted tabular-nums">
                        {e.approved_count}
                      </td>
                      <td className="px-6 py-4 text-right font-bold text-primary-text tabular-nums">
                        {e.points}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </Container>
    </>
  );
}
