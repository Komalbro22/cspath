import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Newspaper, Rss } from "lucide-react";
import { Badge, Container, PageHeader } from "@/components/ui/Primitives";
import { formatISTDate } from "@/lib/date";
import { siteConfig } from "@/lib/siteConfig";
import {
  COURSE_TAG_LABELS,
  isUpdateCategory,
  isUpdateCourseTag,
  UPDATE_CATEGORIES,
} from "@/lib/updates";
import { getCachedPublishedUpdates } from "@/lib/supabase/publicCache";

export const metadata: Metadata = {
  title: "ICSI Updates & Announcements",
  description:
    "Verified ICSI announcements, exam dates, registration deadlines, results, syllabus amendments, and CS student guides — with official ICSI sources.",
  alternates: {
    canonical: `${siteConfig.url}/updates`,
    types: {
      "application/rss+xml": `${siteConfig.url}/updates/rss.xml`,
    },
  },
};

export default async function UpdatesIndexPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; course?: string }>;
}) {
  const params = await searchParams;
  const activeCategory =
    params.category && isUpdateCategory(params.category) ? params.category : "";
  const activeCourse =
    params.course && isUpdateCourseTag(params.course) && params.course !== "all"
      ? params.course
      : "";

  const { items, tableReady } = await getCachedPublishedUpdates(100);
  const filtered = items.filter((u) => {
    if (activeCategory && u.category !== activeCategory) return false;
    if (activeCourse && u.course_tag !== activeCourse && u.course_tag !== "all") {
      return false;
    }
    return true;
  });

  const buildHref = (cat: string) => {
    const sp = new URLSearchParams();
    if (cat) sp.set("category", cat);
    if (activeCourse) sp.set("course", activeCourse);
    const qs = sp.toString();
    return qs ? `/updates?${qs}` : "/updates";
  };

  return (
    <>
      <PageHeader
        eyebrow="Verified ICSI updates"
        title="Exam dates, announcements & student guides."
        description="Every update links directly to its official ICSI source. Deadlines are updated in place whenever ICSI issues an extension."
      />

      <Container className="py-10 md:py-14 space-y-8">
        {/* Category filter chips + RSS */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <nav
            aria-label="Update categories"
            className="flex flex-wrap items-center gap-1.5"
          >
            <Link
              href={buildHref("")}
              aria-current={!activeCategory ? "page" : undefined}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                !activeCategory
                  ? "bg-primary text-white"
                  : "border border-border bg-surface text-ink-muted hover:text-ink hover:bg-surface-muted"
              }`}
            >
              All
            </Link>
            {UPDATE_CATEGORIES.map((cat) => {
              const active = activeCategory === cat;
              return (
                <Link
                  key={cat}
                  href={buildHref(cat)}
                  aria-current={active ? "page" : undefined}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? "bg-primary text-white"
                      : "border border-border bg-surface text-ink-muted hover:text-ink hover:bg-surface-muted"
                  }`}
                >
                  {cat}
                </Link>
              );
            })}
          </nav>

          <a
            href="/updates/rss.xml"
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-border-strong bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-surface-muted"
          >
            <Rss className="h-3.5 w-3.5 text-accent-text" aria-hidden="true" />
            RSS Feed
          </a>
        </div>

        {!tableReady ? (
          <div className="rounded-3xl border border-border bg-surface p-8 text-center text-sm text-ink-muted">
            Updates are being set up. Run the Updates PR A migration in Supabase
            to activate announcements.
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-border bg-surface p-10 text-center space-y-3">
            <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-soft text-primary-text">
              <Newspaper className="h-6 w-6" aria-hidden="true" />
            </span>
            <h2 className="text-xl font-bold text-ink">
              No updates published{activeCategory ? ` in ${activeCategory}` : ""} yet
            </h2>
            <p className="mx-auto max-w-md text-sm text-ink-muted">
              Only verified official ICSI announcements are published here. Check
              back soon or browse courses in the meantime.
            </p>
            <Link
              href={activeCategory ? "/updates" : "/courses"}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-white hover:bg-primary-hover"
            >
              {activeCategory ? "Show all categories" : "Browse courses"}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((item) => (
              <Link
                key={item.id}
                href={`/updates/${item.slug}`}
                className="group flex flex-col justify-between gap-4 overflow-hidden rounded-3xl border border-border bg-surface p-5 transition-colors hover:border-primary/40 hover:bg-surface-muted/40"
              >
                <div className="space-y-3">
                  {item.featured_image_url && (
                    <div className="aspect-[16/9] w-full overflow-hidden rounded-2xl border border-border bg-bg">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.featured_image_url}
                        alt={item.title}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone="neutral">{item.category}</Badge>
                    {isUpdateCourseTag(item.course_tag) && item.course_tag !== "all" && (
                      <Badge tone="primary">{COURSE_TAG_LABELS[item.course_tag]}</Badge>
                    )}
                  </div>
                  <h2 className="text-lg font-bold text-ink leading-snug group-hover:text-primary-text">
                    {item.title}
                  </h2>
                  {item.summary && (
                    <p className="text-sm text-ink-muted line-clamp-2">
                      {item.summary}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-border pt-3 text-xs text-ink-muted">
                  <span className="tabular-nums">
                    {formatISTDate(item.published_at ?? item.updated_at)}
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold text-primary-text">
                    Read update
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </Container>
    </>
  );
}
