import type { Metadata } from "next";
import { unstable_noStore as noStore } from "next/cache";
import { notFound, permanentRedirect } from "next/navigation";
import { ChapterTabsShell } from "@/components/ChapterTabsShell";
import { PrintNoteButton } from "@/components/PrintNoteButton";
import { formatISTDate } from "@/lib/date";
import { resolveChapterBySlugs } from "@/lib/supabase/chapterQueries";
import { getCachedPublicStudyNote } from "@/lib/supabase/publicCache";
import { createClient } from "@/lib/supabase/server";
import { siteConfig } from "@/lib/siteConfig";

type PageProps = {
  params: Promise<{ course: string; paper: string; chapter: string }>;
};

function buildNoteTitle(noteTitle: string, courseName: string, paperCode: string) {
  const hasLabel = /study\s+notes/i.test(noteTitle);
  return hasLabel
    ? `${noteTitle} | ${courseName} Paper ${paperCode}`
    : `${noteTitle} — Study Notes | ${courseName} Paper ${paperCode}`;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { course, paper, chapter } = await params;
  const resolved = await resolveChapterBySlugs(course, paper, chapter, "notes");
  if (resolved.status !== "ok") return { title: "Study Notes" };

  const { ctx } = resolved;
  const note = ctx.isAdmin
    ? (
        await (await createClient())
          .from("study_notes")
          .select("title, summary, published, updated_at")
          .eq("chapter_id", ctx.chapter.id)
          .maybeSingle()
      ).data
    : await getCachedPublicStudyNote(ctx.chapter.id);

  if (!note || (!note.published && !ctx.isAdmin)) return { title: "Study Notes" };

  const isDraft = !note.published || ctx.isDraftPreview;
  if (isDraft) noStore();

  const canonical = `${siteConfig.url}${ctx.basePath}/notes`;
  const description =
    note.summary ||
    `Concise study notes for ${ctx.chapter.title} (${ctx.course.short_name} Paper ${ctx.paper.code}).`;

  return {
    title: buildNoteTitle(note.title, ctx.course.short_name, ctx.paper.code),
    description,
    alternates: { canonical },
    openGraph: {
      title: note.title,
      description,
      url: canonical,
      type: "article",
      modifiedTime: note.updated_at,
    },
    ...(isDraft ? { robots: { index: false, follow: false } } : {}),
  };
}

export default async function ChapterNotesPage({ params }: PageProps) {
  const { course, paper, chapter } = await params;
  const resolved = await resolveChapterBySlugs(course, paper, chapter, "notes");

  if (resolved.status === "redirect") permanentRedirect(resolved.redirectTo);
  if (resolved.status === "not_found") notFound();

  const { ctx } = resolved;
  const note = ctx.isAdmin
    ? (
        await (await createClient())
          .from("study_notes")
          .select("*")
          .eq("chapter_id", ctx.chapter.id)
          .maybeSingle()
      ).data
    : await getCachedPublicStudyNote(ctx.chapter.id);

  if (!note || (!note.published && !ctx.isAdmin)) {
    notFound();
  }

  const isDraft = !note.published || ctx.isDraftPreview;
  if (isDraft) noStore();

  const showLegend = /badge-(?:hq|sub|trap)/.test(note.sanitized_html);

  return (
    <ChapterTabsShell ctx={ctx} activeTab="notes" pageTitle={note.title}>
      <article className="mx-auto max-w-4xl rounded-3xl border border-border bg-surface p-6 sm:p-10 print-only-content space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary-text">
              {ctx.course.short_name} · Paper {ctx.paper.code} · {ctx.chapter.title}
            </p>
            <h2 className="hidden print:block text-2xl font-bold text-black">
              {note.title}
            </h2>
            {note.summary && (
              <p className="max-w-2xl text-sm leading-relaxed text-ink-muted">
                {note.summary}
              </p>
            )}
            <p className="text-xs text-ink-muted">
              Last updated: {formatISTDate(note.updated_at)}
              {!note.published && (
                <span className="ml-2 rounded-full bg-danger-soft px-2 py-0.5 font-semibold text-danger no-print">
                  Draft (admin only)
                </span>
              )}
            </p>
          </div>
          <PrintNoteButton />
        </div>

        {showLegend && (
          <div className="no-print flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-border bg-surface-muted/60 px-4 py-2.5 text-[11px] text-ink-muted">
            <span className="font-semibold text-ink">Tag guide:</span>
            <span>
              <strong className="rounded bg-[#ffe4e6] px-1.5 py-0.5 text-[#9f1239]">
                HIDDEN Q
              </strong>{" "}
              likely exam question
            </span>
            <span>
              <strong className="rounded bg-[#ccfbf1] px-1.5 py-0.5 text-[#0f766e]">
                BOOK SUB
              </strong>{" "}
              ICSI module sub-topic
            </span>
            <span>
              <strong className="rounded bg-[#ffedd5] px-1.5 py-0.5 text-[#9a3412]">
                EXAM TRAP
              </strong>{" "}
              common mistake / typo
            </span>
          </div>
        )}

        <div
          className="cs-study-note"
          dangerouslySetInnerHTML={{ __html: note.sanitized_html }}
        />
      </article>
    </ChapterTabsShell>
  );
}
