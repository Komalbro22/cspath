import { cache } from "react";
import { unstable_noStore as noStore } from "next/cache";
import { createClient } from "./server";
import { getAuthContext } from "./queries";
import { getCachedPublicChapter } from "./publicCache";
import type {
  ChapterRow,
  CourseRow,
  PaperRow,
} from "./types";

export interface ResolvedChapterContext {
  course: CourseRow;
  paper: PaperRow;
  chapter: ChapterRow;
  isAdmin: boolean;
  hasSignedInUser: boolean;
  isDraftPreview: boolean;
  tabs: {
    hasNote: boolean;
    noteIsDraft: boolean;
    questionsCount: number;
    hasDraftQuestions: boolean;
    formatsCount: number;
    hasDraftFormats: boolean;
    quizCount: number;
    hasDraftQuiz: boolean;
  };
  basePath: string;
}

/**
 * Request-deduped chapter resolver (`React.cache()`):
 * - Anonymous & regular student visitors use the cookie-free `unstable_cache` bundle
 *   (1 joined Postgres query on cache miss, 0 DB calls on cache hit).
 * - Signed-in admins bypass the cache completely (`noStore()`) so draft previews
 *   are live, never cached, and never indexed.
 */
export const resolveChapterBySlugs = cache(
  async (
    courseSlug: string,
    paperSlug: string,
    chapterSlug: string,
    subTab: "" | "notes" | "questions" | "formats" | "quiz" = ""
  ): Promise<
    | { status: "ok"; ctx: ResolvedChapterContext }
    | { status: "redirect"; redirectTo: string }
    | { status: "not_found" }
  > => {
    const auth = await getAuthContext();
    const isAdmin = Boolean(
      auth && auth.profile.role === "admin" && !auth.profile.is_blocked
    );

    // Non-admin path: fast cookie-free cached public bundle (published rows only!).
    if (!isAdmin) {
      const pub = await getCachedPublicChapter(courseSlug, paperSlug, chapterSlug, subTab);
      if (pub.status !== "ok") return pub;

      return {
        status: "ok",
        ctx: {
          course: pub.data.course,
          paper: pub.data.paper,
          chapter: pub.data.chapter,
          isAdmin: false,
          hasSignedInUser: Boolean(auth?.user),
          isDraftPreview: false,
          tabs: {
            hasNote: pub.data.tabs.hasNote,
            noteIsDraft: false,
            questionsCount: pub.data.tabs.questionsCount,
            hasDraftQuestions: false,
            formatsCount: pub.data.tabs.formatsCount,
            hasDraftFormats: false,
            quizCount: pub.data.tabs.quizCount,
            hasDraftQuiz: false,
          },
          basePath: pub.data.basePath,
        },
      };
    }

    // Admin path: live uncached single joined lookup so draft content previews cleanly.
    noStore();
    const supabase = await createClient();

    const { data: joined } = await supabase
      .from("chapters")
      .select("*, papers!inner(*, courses!inner(*))")
      .eq("slug", chapterSlug)
      .eq("papers.slug", paperSlug)
      .eq("papers.courses.slug", courseSlug)
      .maybeSingle();

    if (!joined) {
      const { data: red } = await supabase
        .from("chapter_slug_redirects")
        .select(
          "chapters!inner(slug, published), papers!inner(slug, courses!inner(slug))"
        )
        .eq("old_slug", chapterSlug)
        .eq("papers.slug", paperSlug)
        .eq("papers.courses.slug", courseSlug)
        .maybeSingle();

      if (red) {
        const chObj = Array.isArray(red.chapters) ? red.chapters[0] : red.chapters;
        const pObj = Array.isArray(red.papers) ? red.papers[0] : red.papers;
        const cObj = pObj
          ? Array.isArray(pObj.courses)
            ? pObj.courses[0]
            : pObj.courses
          : null;
        if (chObj?.slug && pObj?.slug && cObj?.slug) {
          const suffix = subTab ? `/${subTab}` : "";
          return {
            status: "redirect",
            redirectTo: `/courses/${cObj.slug}/${pObj.slug}/${chObj.slug}${suffix}`,
          };
        }
      }
      return { status: "not_found" };
    }

    const paperRaw = Array.isArray(joined.papers) ? joined.papers[0] : joined.papers;
    const courseRaw = paperRaw
      ? Array.isArray(paperRaw.courses)
        ? paperRaw.courses[0]
        : paperRaw.courses
      : null;

    if (!paperRaw || !courseRaw) return { status: "not_found" };

    const { papers: _p, ...chapter } = joined as ChapterRow & { papers: unknown };
    void _p;
    const { courses: _c, ...paper } = paperRaw as PaperRow & { courses: unknown };
    void _c;
    const course = courseRaw as CourseRow;

    const [noteRes, qRes, fRes, quizRes] = await Promise.all([
      supabase
        .from("study_notes")
        .select("published")
        .eq("chapter_id", chapter.id)
        .maybeSingle(),
      supabase
        .from("chapter_questions")
        .select("published")
        .eq("chapter_id", chapter.id),
      supabase
        .from("chapter_formats")
        .select("published")
        .eq("chapter_id", chapter.id),
      supabase
        .from("quiz_questions")
        .select("published")
        .eq("chapter_id", chapter.id),
    ]);

    const noteRow = noteRes.error ? null : noteRes.data;
    const qRows = qRes.error ? [] : (qRes.data ?? []);
    const fRows = fRes.error ? [] : (fRes.data ?? []);
    const quizRows = quizRes.error ? [] : (quizRes.data ?? []);
    const isDraftPreview = !course.published || !paper.published || !chapter.published;

    return {
      status: "ok",
      ctx: {
        course,
        paper,
        chapter,
        isAdmin: true,
        hasSignedInUser: true,
        isDraftPreview,
        tabs: {
          hasNote: Boolean(noteRow),
          noteIsDraft: Boolean(noteRow && !noteRow.published),
          questionsCount: qRows.length,
          hasDraftQuestions: qRows.some((q) => !q.published),
          formatsCount: fRows.length,
          hasDraftFormats: fRows.some((f) => !f.published),
          quizCount: quizRows.length,
          hasDraftQuiz: quizRows.some((qq) => !qq.published),
        },
        basePath: `/courses/${course.slug}/${paper.slug}/${chapter.slug}`,
      },
    };
  }
);
