import type { Metadata } from "next";
import { unstable_noStore as noStore } from "next/cache";
import { notFound, permanentRedirect } from "next/navigation";
import { ChapterTabsShell } from "@/components/ChapterTabsShell";
import { QuestionsListClient } from "@/components/QuestionsListClient";
import { resolveChapterBySlugs } from "@/lib/supabase/chapterQueries";
import { getCachedPublicQuestions } from "@/lib/supabase/publicCache";
import { createClient } from "@/lib/supabase/server";
import { siteConfig } from "@/lib/siteConfig";

type PageProps = {
  params: Promise<{ course: string; paper: string; chapter: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { course, paper, chapter } = await params;
  const resolved = await resolveChapterBySlugs(course, paper, chapter, "questions");
  if (resolved.status !== "ok") return { title: "Questions" };

  const { ctx } = resolved;
  if (ctx.tabs.questionsCount === 0) return { title: "Questions" };

  const isDraft = ctx.isDraftPreview || ctx.tabs.hasDraftQuestions;
  if (isDraft) noStore();

  const canonical = `${siteConfig.url}${ctx.basePath}/questions`;
  const description = `Practice questions with hidden answers for ${ctx.chapter.title} (${ctx.course.short_name} Paper ${ctx.paper.code}).`;

  return {
    title: `${ctx.chapter.title} — Practice Questions | ${ctx.course.short_name} Paper ${ctx.paper.code}`,
    description,
    alternates: { canonical },
    openGraph: {
      title: `${ctx.chapter.title} — Questions`,
      description,
      url: canonical,
      type: "article",
    },
    ...(isDraft ? { robots: { index: false, follow: false } } : {}),
  };
}

export default async function ChapterQuestionsPage({ params }: PageProps) {
  const { course, paper, chapter } = await params;
  const resolved = await resolveChapterBySlugs(course, paper, chapter, "questions");

  if (resolved.status === "redirect") permanentRedirect(resolved.redirectTo);
  if (resolved.status === "not_found") notFound();

  const { ctx } = resolved;
  const list = ctx.isAdmin
    ? (
        (
          await (await createClient())
            .from("chapter_questions")
            .select("*")
            .eq("chapter_id", ctx.chapter.id)
            .order("sort_order", { ascending: true })
            .order("created_at", { ascending: true })
        ).data ?? []
      )
    : await getCachedPublicQuestions(ctx.chapter.id);

  if (list.length === 0) {
    notFound();
  }

  if (list.some((q) => !q.published) || ctx.isDraftPreview) {
    noStore();
  }

  return (
    <ChapterTabsShell
      ctx={ctx}
      activeTab="questions"
      pageTitle={`${ctx.chapter.title} — Questions`}
    >
      <div className="mx-auto max-w-4xl space-y-6">
        <p className="no-print text-xs text-ink-muted">
          Click any question to reveal its answer. Printing opens all answers
          automatically.
        </p>
        <h2 className="hidden print:block text-2xl font-bold text-black">
          {ctx.course.short_name} · Paper {ctx.paper.code} · {ctx.chapter.title} — Questions
        </h2>
        <QuestionsListClient questions={list} />
      </div>
    </ChapterTabsShell>
  );
}
