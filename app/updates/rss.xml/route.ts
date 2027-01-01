import { siteConfig } from "@/lib/siteConfig";
import { buildUpdatesRssXml } from "@/lib/updates";
import { getCachedPublishedUpdates } from "@/lib/supabase/publicCache";

export const revalidate = 1800;

export async function GET() {
  const { items } = await getCachedPublishedUpdates(50);
  const xml = buildUpdatesRssXml(siteConfig.url, items);

  return new Response(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=3600",
    },
  });
}
