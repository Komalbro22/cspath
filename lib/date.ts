/**
 * India Standard Time (Asia/Kolkata) date helpers so exam countdowns
 * and attempt readiness match Indian calendar dates regardless of server timezone.
 */

export function getTodayInIST(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/**
 * Returns whole calendar days from today (Asia/Kolkata) until examDate (YYYY-MM-DD).
 * Returns 0 if examDate is today or in the past.
 */
export function getDaysUntilIST(examDate: string): number {
  const todayIST = getTodayInIST();
  const [ty, tm, td] = todayIST.split("-").map(Number);
  const [ey, em, ed] = examDate.split("-").map(Number);
  const todayUtc = Date.UTC(ty, tm - 1, td);
  const examUtc = Date.UTC(ey, em - 1, ed);
  return Math.max(0, Math.round((examUtc - todayUtc) / (1000 * 60 * 60 * 24)));
}

export function isFutureOrTodayIST(examDate: string): boolean {
  return examDate >= getTodayInIST();
}

export function getDaysAgoInIST(days: number): string {
  const todayIST = getTodayInIST();
  const [y, m, d] = todayIST.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d - days));
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "UTC",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(dt);
}

export function formatISTDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function formatISTDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}
