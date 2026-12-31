/**
 * Validation helpers shared by auth routes and admin Server Actions.
 */

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

/**
 * Only allow relative internal redirects to prevent open-redirect attacks.
 */
export function getSafeNextPath(raw: string | null | undefined, fallback = "/dashboard"): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return fallback;
  }
  return trimmed;
}

/**
 * Accepts either a raw 11-character YouTube video ID or a standard youtube.com / youtu.be URL.
 */
export function parseYouTubeId(input: string): string | null {
  const trimmed = input.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(trimmed)) {
    return trimmed;
  }

  try {
    const url = new URL(trimmed);
    const host = url.hostname.replace(/^www\./, "").toLowerCase();

    if (host === "youtu.be") {
      const id = url.pathname.replace(/^\/+/, "").split("/")[0];
      return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
    }

    if (host === "youtube.com" || host === "m.youtube.com" || host === "youtube-nocookie.com") {
      const v = url.searchParams.get("v");
      if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return v;

      const segments = url.pathname.split("/").filter(Boolean);
      const embedIdx = segments.findIndex((s) => s === "embed" || s === "shorts" || s === "live");
      if (embedIdx !== -1 && segments[embedIdx + 1]) {
        const id = segments[embedIdx + 1];
        return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
      }
    }
  } catch {
    return null;
  }

  return null;
}

export function isValidHttpUrl(input: string): boolean {
  try {
    const url = new URL(input.trim());
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export function isUuid(input: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    input
  );
}

/**
 * Extracts a starting offset in seconds from YouTube URLs like:
 * - ?v=ID&t=13458s
 * - ?v=ID&t=13458
 * - ?v=ID&t=3h44m18s
 * - ?v=ID&start=120
 */
export function parseYouTubeStartSeconds(input: string): number | null {
  try {
    const url = new URL(input.trim());
    const raw = url.searchParams.get("t") ?? url.searchParams.get("start");
    if (!raw) return null;
    return parseTimestampToSeconds(raw);
  } catch {
    return null;
  }
}

/**
 * Parses friendly timestamps into integer seconds:
 * - "3:44:18" -> 13458
 * - "45:30"   -> 2730
 * - "1h20m5s" -> 4805
 * - "13458s"  -> 13458
 * - "13458"   -> 13458
 * Returns null if blank, or NaN if invalid format.
 */
export function parseTimestampToSeconds(input: string): number | null {
  const trimmed = input.trim().toLowerCase();
  if (!trimmed) return null;

  // HH:MM:SS or MM:SS
  if (/^\d{1,3}:\d{1,2}(:\d{1,2})?$/.test(trimmed)) {
    const parts = trimmed.split(":").map(Number);
    if (parts.length === 2) {
      const [m, s] = parts;
      if (s >= 60) return Number.NaN;
      return m * 60 + s;
    }
    const [h, m, s] = parts;
    if (m >= 60 || s >= 60) return Number.NaN;
    return h * 3600 + m * 60 + s;
  }

  // 1h20m15s style
  if (/^(?:\d+h)?(?:\d+m)?(?:\d+s?)?$/.test(trimmed) && /[hms]/.test(trimmed)) {
    const h = Number(trimmed.match(/(\d+)h/)?.[1] ?? 0);
    const m = Number(trimmed.match(/(\d+)m/)?.[1] ?? 0);
    const s = Number(trimmed.match(/(\d+)s/)?.[1] ?? 0);
    return h * 3600 + m * 60 + s;
  }

  // Raw seconds
  if (/^\d+$/.test(trimmed)) {
    return Number(trimmed);
  }

  return Number.NaN;
}

export function formatSecondsToTimestamp(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

export function buildYouTubeEmbedUrl(
  videoId: string,
  startSeconds?: number | null,
  endSeconds?: number | null
): string {
  const params = new URLSearchParams({ rel: "0" });
  if (typeof startSeconds === "number" && startSeconds > 0) {
    params.set("start", String(Math.floor(startSeconds)));
  }
  if (typeof endSeconds === "number" && endSeconds > 0) {
    params.set("end", String(Math.floor(endSeconds)));
  }
  return `https://www.youtube-nocookie.com/embed/${videoId}?${params.toString()}`;
}
