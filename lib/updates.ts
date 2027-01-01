/**
 * Pure helpers for the CS Path Updates / ICSI News section (SEO, AI-SEO, RSS, validation).
 * Safe to import from Server Components, Route Handlers, Client Components, and Node tests.
 */

export const UPDATE_CATEGORIES = [
  "ICSI Announcements",
  "Exam Dates",
  "Registration & Forms",
  "Results",
  "Syllabus & Amendments",
  "Student Guides",
] as const;

export type UpdateCategory = (typeof UPDATE_CATEGORIES)[number];

export const UPDATE_COURSE_TAGS = [
  "all",
  "cseet",
  "executive",
  "professional",
] as const;

export type UpdateCourseTag = (typeof UPDATE_COURSE_TAGS)[number];

export const COURSE_TAG_LABELS: Record<UpdateCourseTag, string> = {
  all: "All Levels",
  cseet: "CSEET",
  executive: "Executive",
  professional: "Professional",
};

export interface UpdateFaqItem {
  q: string;
  a: string;
}

export interface UpdateKeyDate {
  label: string;
  date: string;
}

export interface UpdateInternalLink {
  label: string;
  href: string;
}

export interface UpdateRow {
  id: string;
  slug: string;
  title: string;
  summary: string;
  quick_answer: string;
  body_html: string;
  category: UpdateCategory;
  course_tag: UpdateCourseTag;
  source_name: string;
  source_url: string;
  published_at: string | null;
  author_name: string;
  seo_title: string;
  seo_description: string;
  faq: UpdateFaqItem[];
  key_dates: UpdateKeyDate[];
  internal_links: UpdateInternalLink[];
  status: "draft" | "published";
  featured_image_url: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export function isUpdateCategory(val: string): val is UpdateCategory {
  return (UPDATE_CATEGORIES as readonly string[]).includes(val);
}

export function isUpdateCourseTag(val: string): val is UpdateCourseTag {
  return (UPDATE_COURSE_TAGS as readonly string[]).includes(val);
}

export function normalizeFaqItems(raw: unknown): UpdateFaqItem[] {
  if (!Array.isArray(raw)) return [];
  const out: UpdateFaqItem[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const q = typeof rec.q === "string" ? rec.q.trim() : "";
    const a = typeof rec.a === "string" ? rec.a.trim() : "";
    if (q && a) out.push({ q: q.slice(0, 260), a: a.slice(0, 1200) });
  }
  return out.slice(0, 12);
}

export function normalizeKeyDates(raw: unknown): UpdateKeyDate[] {
  if (!Array.isArray(raw)) return [];
  const out: UpdateKeyDate[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const label = typeof rec.label === "string" ? rec.label.trim() : "";
    const date = typeof rec.date === "string" ? rec.date.trim() : "";
    if (label && date) out.push({ label: label.slice(0, 140), date: date.slice(0, 80) });
  }
  return out.slice(0, 20);
}

export function normalizeInternalLinks(raw: unknown): UpdateInternalLink[] {
  if (!Array.isArray(raw)) return [];
  const out: UpdateInternalLink[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const label = typeof rec.label === "string" ? rec.label.trim() : "";
    const href = typeof rec.href === "string" ? rec.href.trim() : "";
    // Strictly allow internal relative paths only.
    if (label && href.startsWith("/") && !href.startsWith("//") && !href.includes("\\")) {
      out.push({ label: label.slice(0, 120), href: href.slice(0, 240) });
    }
  }
  return out.slice(0, 8);
}

/** Escapes XML special characters for safe RSS 2.0 output. */
export function escapeXml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** Builds clean RSS 2.0 XML for published updates. */
export function buildUpdatesRssXml(
  siteUrl: string,
  items: Array<{
    slug: string;
    title: string;
    summary: string;
    category: string;
    published_at: string | null;
    updated_at: string;
  }>
): string {
  const base = siteUrl.replace(/\/+$/, "");
  const channelItems = items
    .map((item) => {
      const link = `${base}/updates/${item.slug}`;
      const pubDate = new Date(item.published_at ?? item.updated_at).toUTCString();
      return `    <item>
      <title>${escapeXml(item.title)}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="true">${escapeXml(link)}</guid>
      <category>${escapeXml(item.category)}</category>
      <description>${escapeXml(item.summary || item.title)}</description>
      <pubDate>${pubDate}</pubDate>
    </item>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>CS Path Updates — ICSI Announcements &amp; Exam Dates</title>
    <link>${escapeXml(`${base}/updates`)}</link>
    <description>Verified ICSI announcements, exam dates, registration forms, results, syllabus amendments, and study guides for CS students.</description>
    <language>en-in</language>
    <atom:link href="${escapeXml(`${base}/updates/rss.xml`)}" rel="self" type="application/rss+xml" />
${channelItems}
  </channel>
</rss>`;
}

/** Builds JSON-LD structured data (NewsArticle + optional FAQPage + BreadcrumbList). */
export function buildUpdateJsonLd(
  siteUrl: string,
  siteName: string,
  update: {
    slug: string;
    title: string;
    summary: string;
    quick_answer: string;
    category: string;
    author_name: string;
    source_url: string;
    published_at: string | null;
    updated_at: string;
    featured_image_url: string | null;
    faq: UpdateFaqItem[];
  }
) {
  const base = siteUrl.replace(/\/+$/, "");
  const url = `${base}/updates/${update.slug}`;
  const publishedIso = update.published_at ?? update.updated_at;

  const newsArticle: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: update.title.slice(0, 110),
    description: update.summary || update.quick_answer.slice(0, 160),
    articleSection: update.category,
    datePublished: publishedIso,
    dateModified: update.updated_at,
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    author: { "@type": "Person", name: update.author_name || "CS Path Editorial" },
    publisher: {
      "@type": "Organization",
      name: siteName,
      url: base,
    },
    isBasedOn: update.source_url,
    ...(update.featured_image_url ? { image: [update.featured_image_url] } : {}),
  };

  const breadcrumbs = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: base },
      { "@type": "ListItem", position: 2, name: "Updates", item: `${base}/updates` },
      { "@type": "ListItem", position: 3, name: update.title, item: url },
    ],
  };

  const blocks: Record<string, unknown>[] = [newsArticle, breadcrumbs];

  if (update.faq.length > 0) {
    blocks.push({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: update.faq.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: {
          "@type": "Answer",
          text: f.a,
        },
      })),
    });
  }

  return blocks;
}

/** Clamps SEO metadata strings cleanly to Google recommended lengths. */
export function buildUpdateSeoMeta(update: {
  title: string;
  seo_title: string;
  summary: string;
  quick_answer: string;
  seo_description: string;
}) {
  const title = (update.seo_title.trim() || update.title.trim()).slice(0, 60);
  const rawDesc =
    update.seo_description.trim() ||
    update.summary.trim() ||
    update.quick_answer.trim();
  const description = rawDesc.slice(0, 160);
  return { title, description };
}
