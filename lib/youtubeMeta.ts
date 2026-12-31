/**
 * Best-effort server-side fetch of a YouTube video's total duration in seconds.
 * Used only when an admin adds/edits a lecture without specifying End time or manual duration.
 * Never throws; returns null on timeout, block, or parse failure.
 */
export async function fetchYouTubeDurationSeconds(
  videoId: string
): Promise<number | null> {
  if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);

  try {
    const res = await fetch(`https://www.youtube.com/watch?v=${videoId}`, {
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; CSPathBot/1.0; +https://www.cspath.in)",
        "Accept-Language": "en-US,en;q=0.9",
      },
      cache: "no-store",
    });

    if (!res.ok) return null;
    const html = await res.text();

    // YouTube embeds lengthSeconds in player response JSON or microformat meta tag.
    const m1 = html.match(/"lengthSeconds"\s*:\s*"(\d+)"/);
    if (m1) {
      const sec = Number(m1[1]);
      if (Number.isFinite(sec) && sec > 0) return sec;
    }

    const m2 = html.match(/itemprop="duration"\s+content="PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?"/i);
    if (m2) {
      const h = Number(m2[1] ?? 0);
      const m = Number(m2[2] ?? 0);
      const s = Number(m2[3] ?? 0);
      const total = h * 3600 + m * 60 + s;
      if (total > 0) return total;
    }

    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
