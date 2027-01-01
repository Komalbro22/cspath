import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import {
  MistakeNotebookClient,
  type MistakeItem,
} from "@/components/MistakeNotebookClient";
import { Container, DraftBanner, PageHeader } from "@/components/ui/Primitives";
import { normalizeQuizOptions } from "@/lib/quiz";
import { getAuthContext } from "@/lib/supabase/queries";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Mistake Notebook",
  robots: { index: false, follow: false },
};

export default async function MistakeNotebookPage() {
  const ctx = await getAuthContext();
  if (!ctx) redirect("/login?next=/mistakes");

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_my_mistake_notebook");

  const items: MistakeItem[] = [];
  if (!error && data) {
    for (const row of data) {
      const opts = normalizeQuizOptions(row.options);
      if (!opts) continue;
      items.push({
        quiz_question_id: String(row.quiz_question_id),
        chapter_title: String(row.chapter_title),
        chapter_slug: String(row.chapter_slug),
        paper_code: String(row.paper_code),
        paper_slug: String(row.paper_slug),
        course_slug: String(row.course_slug),
        course_short_name: String(row.course_short_name),
        question_html: String(row.question_html),
        options: opts,
        difficulty: String(row.difficulty ?? "medium"),
        marks: Number(row.marks ?? 1),
        source: String(row.source ?? ""),
        wrong_count: Number(row.wrong_count ?? 1),
      });
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Personal review"
        title="Mistake notebook"
        description="Every wrong quiz answer appears here automatically. Answer it correctly to mark it mastered and clear it from your active list."
      />

      <Container className="py-10 md:py-14 space-y-6">
        <div>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary-text hover:underline"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to dashboard
          </Link>
        </div>

        {error ? (
          <DraftBanner title="Mistake notebook migration pending">
            Run <code>supabase/migrations/20270101000400_quiz_mode.sql</code> to
            enable quiz sessions and your personal Mistake notebook.
          </DraftBanner>
        ) : (
          <MistakeNotebookClient initialItems={items} />
        )}
      </Container>
    </>
  );
}
