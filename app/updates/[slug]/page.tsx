import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import {
  ArrowLeft,
  CalendarDays,
  ChevronRight,
  ExternalLink,
  HelpCircle,
  Sparkles,
} from "lucide-react";
import { Badge, Container } from "@/components/ui/Primitives";
import { formatISTDate } from "@/lib/date";
import { siteConfig } from "@/lib/siteConfig";
import {
  buildUpdateJsonLd,
  buildUpdateSeoMeta,
  COURSE_TAG_LABELS,
  isUpdateCourseTag,
  normalizeFaqItems,
  normalizeInternalLinks,
  normalizeKeyDates,
} from "@/lib/updates";
import { getAuthContext } from "@/lib/supabase/queries";
import {
  getCachedPublishedUpdates,
  getCachedUpdateBySlug,
} from "@/lib/supabase/publicCache";
import { createClient } from "@/lib/supabase/server";

type PageProps = {
  params: Promise<{ slug: string }>;
};

async function loadUpdate(slug: string) {
  const auth = await getAuthContext();
  const isAdmin = Boolean(
    auth && auth.profile.role === "admin" && !auth.profile.is_blocked
  );

  if (!isAdmin) {
    const pub = await getCachedUpdateBySlug(slug);
    return { ...pub, isDraftPreview: false };
  }

  // Admins can preview drafts live without caching or indexing.
  const supabase = await createClient();
  const { data } = await supabase
    .from("updates")
    .select("*")
    .eq("slug", slug)
    .maybeSingle();

  if (data) {
    return {
      status: "ok" as const,
      item: data,
      isDraftPreview: data.status !== "published",
    };
  }

  const pub = await getCachedUpdateBySlug(slug);
  return { ...pub, isDraftPreview: false };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const res = await loadUpdate(slug);
  if (res.status !== "ok") return { title: "Update" };

  const item = res.item;
  const { title, description } = buildUpdateSeoMeta(item);
  const canonical = `${siteConfig.url}/updates/${item.slug}`;

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      title,
      description,
      url: canonical,
      type: "article",
      publishedTime: item.published_at ?? item.updated_at,
      modifiedTime: item.updated_at,
      ...(item.featured_image_url ? { images: [item.featured_image_url] } : {}),
    },
    twitter: {
      card: item.featured_image_url ? "summary_large_image" : "summary",
      title,
      description,
      ...(item.featured_image_url ? { images: [item.featured_image_url] } : {}),
    },
    ...(res.isDraftPreview ? { robots: { index: false, follow: false } } : {}),
  };
}

export default async function UpdateArticlePage({ params }: PageProps) {
  const { slug } = await params;
  const res = await loadUpdate(slug);

  if (res.status === "redirect") permanentRedirect(res.redirectTo);
  if (res.status === "not_found") notFound();

  const item = res.item;
  const faq = normalizeFaqItems(item.faq);
  const keyDates = normalizeKeyDates(item.key_dates);
  const internalLinks = normalizeInternalLinks(item.internal_links);
  const courseLabel = isUpdateCourseTag(item.course_tag)
    ? COURSE_TAG_LABELS[item.course_tag]
    : "All Levels";

  const publishedAt = item.published_at ?? item.updated_at;
  const wasUpdated =
    Boolean(item.published_at) &&
    new Date(item.updated_at).getTime() - new Date(item.published_at!).getTime() >
      60_000;

  const jsonLdBlocks = buildUpdateJsonLd(siteConfig.url, siteConfig.name, {
    slug: item.slug,
    title: item.title,
    summary: item.summary,
    quick_answer: item.quick_answer,
    category: item.category,
    author_name: item.author_name,
    source_url: item.source_url,
    published_at: item.published_at,
    updated_at: item.updated_at,
    featured_image_url: item.featured_image_url,
    faq,
  });

  // Related updates (same category or same course tag)
  const { items: allUpdates } = await getCachedPublishedUpdates(30);
  const related = allUpdates
    .filter(
      (u) =>
        u.id !== item.id &&
        (u.category === item.category ||
          (item.course_tag !== "all" && u.course_tag === item.course_tag))
    )
    .slice(0, 3);

  return (
    <>
      {jsonLdBlocks.map((block, idx) => (
        <script
          key={idx}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(block) }}
        />
      ))}

      <article className="py-10 md:py-14">
        <Container className="max-w-3xl space-y-8">
          {/* Breadcrumbs */}
          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-ink-muted"
          >
            <Link href="/" className="hover:text-primary-text hover:underline">
              Home
            </Link>
            <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <Link href="/updates" className="hover:text-primary-text hover:underline">
              Updates
            </Link>
            <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="text-ink font-semibold truncate max-w-[260px]">
              {item.title}
            </span>
          </nav>

          {res.isDraftPreview && (
            <div
              role="alert"
              className="rounded-2xl border border-border bg-accent-soft px-4 py-3 text-xs font-semibold text-ink"
            >
              Admin draft preview — this update is NOT public or indexed yet.
            </div>
          )}

          {/* Header */}
          <header className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="neutral">{item.category}</Badge>
              <Badge tone="primary">{courseLabel}</Badge>
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-4xl leading-tight">
              {item.title}
            </h1>
            {item.summary && (
              <p className="text-base text-ink-muted leading-relaxed sm:text-lg">
                {item.summary}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-y border-border py-3 text-xs text-ink-muted">
              <span>
                By <strong className="text-ink">{item.author_name}</strong>
              </span>
              <span className="tabular-nums">
                Published{" "}
                <time dateTime={publishedAt}>{formatISTDate(publishedAt)}</time>
              </span>
              {wasUpdated && (
                <span className="font-semibold text-primary-text tabular-nums">
                  Updated on{" "}
                  <time dateTime={item.updated_at}>
                    {formatISTDate(item.updated_at)}
                  </time>
                </span>
              )}
            </div>
          </header>

          {/* Featured image */}
          {item.featured_image_url && (
            <figure className="overflow-hidden rounded-3xl border border-border bg-surface">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={item.featured_image_url}
                alt={item.title}
                loading="lazy"
                className="w-full h-auto object-cover"
              />
            </figure>
          )}

          {/* Quick answer box (AI-SEO lift target: 40-60 words direct answer first) */}
          {item.quick_answer && (
            <section
              aria-label="Quick answer"
              className="rounded-3xl border border-primary/30 bg-primary-soft/35 p-5 sm:p-6 space-y-2"
            >
              <h2 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary-text">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Quick answer
              </h2>
              <p className="text-sm leading-relaxed text-ink sm:text-base font-medium">
                {item.quick_answer}
              </p>
            </section>
          )}

          {/* Key dates table */}
          {keyDates.length > 0 && (
            <section
              aria-labelledby="key-dates-heading"
              className="overflow-hidden rounded-3xl border border-border bg-surface"
            >
              <div className="flex items-center gap-2 border-b border-border bg-surface-muted/60 px-6 py-3.5">
                <CalendarDays className="h-4 w-4 text-primary-text" aria-hidden="true" />
                <h2 id="key-dates-heading" className="text-base font-bold text-ink">
                  Key dates
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border bg-bg text-xs font-semibold uppercase tracking-wider text-ink-muted">
                    <tr>
                      <th className="px-6 py-3">Event</th>
                      <th className="px-6 py-3">Date / Deadline</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {keyDates.map((kd, idx) => (
                      <tr key={idx}>
                        <td className="px-6 py-3 font-medium text-ink">
                          {kd.label}
                        </td>
                        <td className="px-6 py-3 font-semibold text-primary-text tabular-nums">
                          {kd.date}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Sanitized HTML body (server-rendered, zero client JS) */}
          <div
            className="cs-study-note"
            dangerouslySetInnerHTML={{ __html: item.body_html }}
          />

          {/* Official source trust box */}
          <section
            aria-label="Official source"
            className="flex flex-col gap-3 rounded-3xl border border-border bg-surface-muted/60 p-5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="space-y-0.5">
              <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                Official source
              </p>
              <p className="text-sm font-semibold text-ink">
                Source: {item.source_name || "ICSI announcement"}
              </p>
            </div>
            <a
              href={item.source_url}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-semibold text-white hover:bg-primary-hover"
            >
              Verify on official link
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </section>

          {/* Internal study links */}
          {(internalLinks.length > 0 || item.course_tag !== "all") && (
            <section className="rounded-3xl border border-border bg-surface p-5 sm:p-6 space-y-3">
              <h2 className="text-base font-bold text-ink">
                Relevant study resources
              </h2>
              <ul className="flex flex-wrap gap-2">
                {item.course_tag !== "all" && (
                  <li>
                    <Link
                      href={`/courses/${item.course_tag}`}
                      className="inline-flex items-center rounded-xl border border-border-strong bg-bg px-3.5 py-2 text-xs font-semibold text-primary-text hover:bg-surface-muted"
                    >
                      {courseLabel} Syllabus →
                    </Link>
                  </li>
                )}
                {internalLinks.map((lnk, idx) => (
                  <li key={idx}>
                    <Link
                      href={lnk.href}
                      className="inline-flex items-center rounded-xl border border-border-strong bg-bg px-3.5 py-2 text-xs font-semibold text-primary-text hover:bg-surface-muted"
                    >
                      {lnk.label} →
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* FAQ section (mirrors JSON-LD FAQPage) */}
          {faq.length > 0 && (
            <section
              aria-labelledby="faq-heading"
              className="rounded-3xl border border-border bg-surface p-5 sm:p-6 space-y-4"
            >
              <h2
                id="faq-heading"
                className="flex items-center gap-2 text-xl font-bold text-ink"
              >
                <HelpCircle className="h-5 w-5 text-primary-text" aria-hidden="true" />
                Frequently asked questions
              </h2>
              <dl className="divide-y divide-border">
                {faq.map((f, idx) => (
                  <div key={idx} className="py-4 first:pt-0 last:pb-0 space-y-1.5">
                    <dt className="text-base font-bold text-ink">{f.q}</dt>
                    <dd className="text-sm leading-relaxed text-ink-muted">
                      {f.a}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {/* Related updates */}
          {related.length > 0 && (
            <section className="space-y-4 border-t border-border pt-8">
              <h2 className="text-xl font-bold text-ink">Related updates</h2>
              <div className="grid gap-3 sm:grid-cols-3">
                {related.map((r) => (
                  <Link
                    key={r.id}
                    href={`/updates/${r.slug}`}
                    className="rounded-2xl border border-border bg-surface p-4 space-y-2 transition-colors hover:border-primary/40"
                  >
                    <Badge tone="neutral">{r.category}</Badge>
                    <p className="text-sm font-bold text-ink leading-snug line-clamp-2">
                      {r.title}
                    </p>
                    <p className="text-[11px] text-ink-muted tabular-nums">
                      {formatISTDate(r.published_at ?? r.updated_at)}
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          )}

          <div className="pt-2">
            <Link
              href="/updates"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary-text hover:underline"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to all updates
            </Link>
          </div>
        </Container>
      </article>
    </>
  );
}
