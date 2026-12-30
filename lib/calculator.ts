export type TargetStatus = "ok" | "intense" | "revision_only" | "invalid";

export interface DailyTargetResult {
  studyDays: number;
  dailyHours: number | null;
  status: TargetStatus;
  headline: string;
  guidance: string;
}

/**
 * Default revision buffer: the smaller of 30 days and 25% of days left (whole number).
 */
export function getDefaultRevisionDays(daysLeft: number): number {
  if (daysLeft <= 0) return 0;
  return Math.min(30, Math.floor(daysLeft * 0.25));
}

/**
 * Computes daily study target = hoursLeft / (daysLeft - revisionDays).
 * Gracefully handles zero or negative study days.
 */
export function calculateDailyTarget(
  hoursLeft: number,
  daysLeft: number,
  revisionDays: number
): DailyTargetResult {
  const safeHours = Math.max(0, hoursLeft);
  const safeDays = Math.max(0, Math.round(daysLeft));
  const safeRevision = Math.max(0, Math.round(revisionDays));
  const studyDays = safeDays - safeRevision;

  if (safeDays === 0) {
    return {
      studyDays: 0,
      dailyHours: null,
      status: "invalid",
      headline: "No days left before the exam",
      guidance:
        "Pick an upcoming exam attempt date (at least 1 day away) to plan your daily study target.",
    };
  }

  if (studyDays < 0) {
    return {
      studyDays,
      dailyHours: null,
      status: "invalid",
      headline: "Revision days exceed days left",
      guidance: `You set ${safeRevision} revision days, which is ${Math.abs(studyDays)} ${
        Math.abs(studyDays) === 1 ? "day" : "days"
      } more than the ${safeDays} ${
        safeDays === 1 ? "day" : "days"
      } remaining. Lower revision days below ${safeDays} to calculate a daily target.`,
    };
  }

  if (studyDays === 0) {
    return {
      studyDays: 0,
      dailyHours: null,
      status: "revision_only",
      headline: "Revision mode only",
      guidance:
        safeHours > 0
          ? "Every remaining day is reserved for revision, leaving 0 days for first reading. Lower your revision buffer to fit new study hours, or focus on revising completed chapters."
          : "All remaining days are reserved for revision. Great time to review high-weightage chapters and past mistakes.",
    };
  }

  const rawDaily = safeHours / studyDays;
  const rounded = Math.round(rawDaily * 10) / 10;

  if (rounded > 8) {
    return {
      studyDays,
      dailyHours: rounded,
      status: "intense",
      headline: `${rounded.toFixed(1)} hrs/day is very tight`,
      guidance:
        "That pace is hard to sustain every day. Consider prioritising high-weightage chapters or trimming the revision buffer slightly (without dropping it to zero).",
    };
  }

  if (rounded > 5) {
    return {
      studyDays,
      dailyHours: rounded,
      status: "intense",
      headline: `${rounded.toFixed(1)} hrs/day needs steady focus`,
      guidance:
        "Workable if you study full-time, tight if you have articleship or college. Keep buffer days for missed sessions.",
    };
  }

  return {
    studyDays,
    dailyHours: rounded,
    status: "ok",
    headline: "A manageable daily pace",
    guidance: `Spread ${safeHours} hours across ${studyDays} study ${
      studyDays === 1 ? "day" : "days"
    }, keeping ${safeRevision} ${
      safeRevision === 1 ? "day" : "days"
    } protected solely for revision.`,
  };
}
