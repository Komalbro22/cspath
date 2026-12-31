import type { Metadata } from "next";
import { unstable_noStore as noStore } from "next/cache";
import { notFound, permanentRedirect } from "next/navigation";
import { ChapterTabsShell } from "@/components/ChapterTabsShell";
import { PrintNoteButton } from "@/components/PrintNoteButton";
import { formatISTDate } from "@/lib/date";
import { resolveChapterBySlugs } from "@/lib/supabase/chapterQueries";
import { getCachedPublicFormats } from "@/lib/supabase/publicCache";
import { createClient } from "@/lib/supabase/server";
import { siteConfig } from "@/lib/siteConfig";

type PageProps = {
  params: Promise<{ course: string; paper: string; chapter: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { course, paper, chapter } = await params;
  const resolved = await resolveChapterBySlugs(course, paper, chapter, "formats");
  if (resolved.status !== "ok") return { title: "Formats" };

  const { ctx } = resolved;
  if (ctx.tabs.formatsCount === 0) return { title: "Formats" };

  const isDraft = ctx.isDraftPreview || ctx.tabs.hasDraftFormats;
  if (isDraft) noStore();

  const canonical = `${siteConfig.url}${ctx.basePath}/formats`;
  const description = `Drafting formats and templates for ${ctx.chapter.title} (${ctx.course.short_name} Paper ${ctx.paper.code}).`;

  return {
    title: `${ctx.chapter.title} — Formats | ${ctx.course.short_name} Paper ${ctx.paper.code}`,
    description,
    alternates: { canonical },
    openGraph: {
      title: `${ctx.chapter.title} — Formats`,
      description,
      url: canonical,
      type: "article",
    },
    ...(isDraft ? { robots: { index: false, follow: false } } : {}),
  };
}

export default async function ChapterFormatsPage({ params }: PageProps) {
  const { course, paper, chapter } = await params;
  const resolved = await resolveChapterBySlugs(course, paper, chapter, "formats");

  if (resolved.status === "redirect") permanentRedirect(resolved.redirectTo);
  if (resolved.status === "not_found") notFound();

  const { ctx } = resolved;
  const list = ctx.isAdmin
    ? (
        (
          await (await createClient())
            .from("chapter_formats")
            .select("*")
            .eq("chapter_id", ctx.chapter.id)
            .order("sort_order", { ascending: true })
            .order("created_at", { ascending: true })
        ).data ?? []
      )
    : await getCachedPublicFormats(ctx.chapter.id);

  if (list.length === 0) {
    notFound();
  }

  if (list.some((f) => !f.published) || ctx.isDraftPreview) {
    noStore();
  }

  return (
    <ChapterTabsShell
      ctx={ctx}
      activeTab="formats"
      pageTitle={`${ctx.chapter.title} — Formats`}
    >
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-semibold text-ink-muted tabular-nums">
            {list.length} {list.length === 1 ? "format" : "formats"} available
          </p>
          <PrintNoteButton />
        </div>

        <h2 className="hidden print:block text-2xl font-bold text-black">
          {ctx.course.short_name} · Paper {ctx.paper.code} · {ctx.chapter.title} — Formats
        </h2>

        {list.map((fmt) => (
          <article
            key={fmt.id}
            className="print-card rounded-3xl border border-border bg-surface p-6 sm:p-8 space-y-4"
          >
            <div className="border-b border-border pb-4 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-xl font-bold text-ink">{fmt.title}</h3>
                {!fmt.published && (
                  <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[11px] font-semibold text-danger no-print">
                    Draft (admin only)
                  </span>
                )}
              </div>
              {fmt.summary && (
                <p className="text-sm text-ink-muted">{fmt.summary}</p>
              )}
              <p className="text-xs text-ink-muted">
                Last updated: {formatISTDate(fmt.updated_at)}
              </p>
            </div>
            <div
              className="cs-study-note"
              dangerouslySetInnerHTML={{ __html: fmt.sanitized_html }}
            />
          </article>
        ))}
      </div>
    </ChapterTabsShell>
  );
}
