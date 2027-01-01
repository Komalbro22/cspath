import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { ArrowRight, Lock } from "lucide-react";
import {
  ChapterQuizClient,
  type SafeQuizQuestionItem,
} from "@/components/ChapterQuizClient";
import { ChapterTabsShell } from "@/components/ChapterTabsShell";
import { DraftBanner } from "@/components/ui/Primitives";
import { normalizeQuizOptions, QUIZ_SESSION_SIZE, isQuizDifficulty } from "@/lib/quiz";
import { resolveChapterBySlugs } from "@/lib/supabase/chapterQueries";
import { createClient } from "@/lib/supabase/server";

type PageProps = {
  params: Promise<{ course: string; paper: string; chapter: string }>;
};

export const metadata: Metadata = {
  title: "Chapter Quiz",
  robots: { index: false, follow: false },
};

export default async function ChapterQuizPage({ params }: PageProps) {
  const { course, paper, chapter } = await params;
  const resolved = await resolveChapterBySlugs(course, paper, chapter, "quiz");

  if (resolved.status === "redirect") permanentRedirect(resolved.redirectTo);
  if (resolved.status === "not_found") notFound();

  const { ctx } = resolved;

  if (ctx.tabs.quizCount === 0 && !ctx.isAdmin) {
    notFound();
  }

  // Signed-out visitors see a clean prompt — no quiz items or answers are sent.
  if (!ctx.hasSignedInUser) {
    return (
      <ChapterTabsShell
        ctx={ctx}
        activeTab="quiz"
        pageTitle={`${ctx.chapter.title} — Quiz`}
      >
        <div className="mx-auto max-w-xl rounded-3xl border border-border bg-surface p-8 text-center space-y-4">
          <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-soft text-primary-text">
            <Lock className="h-6 w-6" aria-hidden="true" />
          </span>
          <div className="space-y-1.5">
            <h2 className="text-xl font-bold text-ink">
              Sign in to start this quiz
            </h2>
            <p className="text-sm text-ink-muted">
              Answers are checked server-side, and wrong answers are saved to
              your personal Mistake notebook so you can retry them anytime.
            </p>
          </div>
          <Link
            href={`/login?next=${encodeURIComponent(`${ctx.basePath}/quiz`)}`}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-white hover:bg-primary-hover"
          >
            Sign in to continue
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </ChapterTabsShell>
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_chapter_quiz_questions", {
    p_chapter_id: ctx.chapter.id,
    p_limit: QUIZ_SESSION_SIZE,
  });

  if (error) {
    return (
      <ChapterTabsShell
        ctx={ctx}
        activeTab="quiz"
        pageTitle={`${ctx.chapter.title} — Quiz`}
      >
        <DraftBanner title="Quiz setup pending">
          Run <code>supabase/migrations/20270101000400_quiz_mode.sql</code> to
          activate interactive chapter quizzes and the Mistake notebook.
        </DraftBanner>
      </ChapterTabsShell>
    );
  }

  const items: SafeQuizQuestionItem[] = [];
  for (const row of data ?? []) {
    const opts = normalizeQuizOptions(row.options);
    if (!opts) continue;
    const diffStr = String(row.difficulty);
    items.push({
      id: String(row.id),
      question_html: String(row.question_html ?? ""),
      options: opts,
      difficulty: isQuizDifficulty(diffStr) ? diffStr : "medium",
      marks: Number(row.marks ?? 1),
      source: String(row.source ?? ""),
    });
  }

  return (
    <ChapterTabsShell
      ctx={ctx}
      activeTab="quiz"
      pageTitle={`${ctx.chapter.title} — Quiz`}
    >
      <ChapterQuizClient questions={items} chapterTitle={ctx.chapter.title} />
    </ChapterTabsShell>
  );
}
