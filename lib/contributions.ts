/**
 * Pure helpers for Community Contributions, Points, Badges, and Role Ladder.
 * Safe to import in Server Components, Client Components, Server Actions, and Node tests.
 */

export const BADGE_TIERS = [
  { key: "platinum", label: "Platinum", minPoints: 1000 },
  { key: "gold", label: "Gold", minPoints: 400 },
  { key: "silver", label: "Silver", minPoints: 150 },
  { key: "bronze", label: "Bronze", minPoints: 50 },
] as const;

export type BadgeTierKey = (typeof BADGE_TIERS)[number]["key"] | "none";

export interface ContributorBadge {
  key: BadgeTierKey;
  label: string;
  minPoints: number;
}

export function getBadgeForPoints(points: number): ContributorBadge {
  const safe = Number.isFinite(points) ? points : 0;
  for (const tier of BADGE_TIERS) {
    if (safe >= tier.minPoints) return tier;
  }
  return { key: "none", label: "Member", minPoints: 0 };
}

export const POINT_VALUES = {
  approved_lecture: 10,
  approved_notes: 20,
  helpful_report: 5,
  first_approved_bonus: 5,
} as const;

export const APP_ROLES = [
  "student",
  "contributor",
  "top_contributor",
  "moderator",
  "admin",
] as const;

export type AppRole = (typeof APP_ROLES)[number];

export const ROLE_LABELS: Record<AppRole, string> = {
  student: "Student",
  contributor: "Contributor",
  top_contributor: "Top Contributor",
  moderator: "Moderator",
  admin: "Admin",
};

/** Daily lecture suggestion limit by role. */
export function getDailyLectureSuggestionLimit(role: string): number {
  if (role === "top_contributor" || role === "moderator" || role === "admin") {
    return 10;
  }
  return 5;
}

/** Strips HTML tags and trims user-submitted text safely. */
export function sanitizePlainText(input: string, maxLength: number): string {
  return input
    .replace(/<[^>]*>/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

/**
 * Pure check mirroring DB role promotion rules:
 * - student -> contributor after 1 approved submission
 * - contributor -> top_contributor when Gold badge (400 pts) OR in monthly top 10
 * - NEVER automatically promotes to moderator or admin.
 * - NEVER demotes moderator or admin.
 */
export function computeAutoRole(input: {
  currentRole: AppRole;
  approvedCount: number;
  totalPoints: number;
  isMonthlyTop10: boolean;
}): AppRole {
  const { currentRole, approvedCount, totalPoints, isMonthlyTop10 } = input;
  if (currentRole === "admin" || currentRole === "moderator") {
    return currentRole;
  }
  if (totalPoints >= 400 || isMonthlyTop10) {
    return "top_contributor";
  }
  if (approvedCount >= 1) {
    return currentRole === "top_contributor" ? "top_contributor" : "contributor";
  }
  return "student";
}

/**
 * Strict check: only admin-grantable roles are allowed in the Admin Users UI.
 * Never allows promoting to or demoting from 'admin' via UI.
 */
export function isAdminAssignableRole(value: string): value is Exclude<AppRole, "admin"> {
  return (
    value === "student" ||
    value === "contributor" ||
    value === "top_contributor" ||
    value === "moderator"
  );
}

/** Returns true when a moderator may act on a resource path under /admin. */
export function canModeratorAccessAdminPath(pathname: string): boolean {
  return (
    pathname === "/admin/submissions" ||
    pathname.startsWith("/admin/submissions/") ||
    pathname === "/admin/reports" ||
    pathname.startsWith("/admin/reports/")
  );
}

/** Ensures a reviewer never gets approval rights or points on their own submission. */
export function isSelfApproval(submitterId: string, reviewerId: string): boolean {
  return Boolean(submitterId && reviewerId && submitterId === reviewerId);
}
