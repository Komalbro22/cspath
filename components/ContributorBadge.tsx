import { Award, Crown, Medal, ShieldCheck, Sparkles } from "lucide-react";
import type { AppRole, BadgeTierKey } from "@/lib/contributions";

const BADGE_STYLE: Record<
  BadgeTierKey,
  { label: string; className: string }
> = {
  platinum: {
    label: "Platinum",
    className: "border-primary/40 bg-primary-soft text-primary-text",
  },
  gold: {
    label: "Gold",
    className: "border-accent/50 bg-accent-soft text-accent-text",
  },
  silver: {
    label: "Silver",
    className: "border-border-strong bg-surface-muted text-ink",
  },
  bronze: {
    label: "Bronze",
    className: "border-border-strong bg-bg text-ink-muted",
  },
  none: {
    label: "Member",
    className: "border-border bg-bg text-ink-muted",
  },
};

export function ContributorBadge({
  badge,
}: {
  badge: string;
}) {
  const key = (
    badge === "platinum" ||
    badge === "gold" ||
    badge === "silver" ||
    badge === "bronze"
      ? badge
      : "none"
  ) as BadgeTierKey;
  const style = BADGE_STYLE[key];

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${style.className}`}
    >
      {key === "platinum" ? (
        <Crown className="h-3 w-3" aria-hidden="true" />
      ) : key === "gold" || key === "silver" || key === "bronze" ? (
        <Medal className="h-3 w-3" aria-hidden="true" />
      ) : (
        <Award className="h-3 w-3" aria-hidden="true" />
      )}
      {style.label}
    </span>
  );
}

export function RoleBadge({ role }: { role: string | null | undefined }) {
  const r = role as AppRole | undefined;
  if (r === "admin") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-primary-soft px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary-text">
        <ShieldCheck className="h-3 w-3" aria-hidden="true" />
        Admin
      </span>
    );
  }
  if (r === "moderator") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-success-text">
        <ShieldCheck className="h-3 w-3" aria-hidden="true" />
        Moderator
      </span>
    );
  }
  if (r === "top_contributor") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-accent-text">
        <Sparkles className="h-3 w-3" aria-hidden="true" />
        Top Contributor
      </span>
    );
  }
  if (r === "contributor") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-surface-muted px-2 py-0.5 text-[10px] font-semibold text-ink-muted">
        Contributor
      </span>
    );
  }
  return null;
}
