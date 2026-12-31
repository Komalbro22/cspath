import { unstable_noStore as noStore } from "next/cache";
import { createClient } from "./server";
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
  };
  basePath: string;
}

/**
 * Resolves /courses/[course]/[paper]/[chapter] cleanly.
 * - If the chapter slug matches a saved redirect in chapter_slug_redirects,
 *   returns { redirectTo: string } so callers issue a 308 permanentRedirect().
 * - Never exposes unpublished content to anon/student users.
 * - Sets noStore() whenever an admin previews draft content.
 */
export async function resolveChapterBySlugs(
  courseSlug: string,
  paperSlug: string,
  chapterSlug: string,
  subTab: "" | "notes" | "questions" | "formats" = ""
): Promise<
  | { status: "ok"; ctx: ResolvedChapterContext }
  | { status: "redirect"; redirectTo: string }
  | { status: "not_found" }
> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let isAdmin = false;
  if (user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role, is_blocked")
      .eq("id", user.id)
      .maybeSingle();
    isAdmin = Boolean(profile && profile.role === "admin" && !profile.is_blocked);
  }

  // Admin requests must never be cached.
  if (isAdmin) noStore();

  const { data: course } = await supabase
    .from("courses")
    .select("*")
    .eq("slug", courseSlug)
    .maybeSingle();

  if (!course || (!course.published && !isAdmin)) {
    return { status: "not_found" };
  }

  const { data: paper } = await supabase
    .from("papers")
    .select("*")
    .eq("course_id", course.id)
    .eq("slug", paperSlug)
    .maybeSingle();

  if (!paper || (!paper.published && !isAdmin)) {
    return { status: "not_found" };
  }

  const { data: chapter } = await supabase
    .from("chapters")
    .select("*")
    .eq("paper_id", paper.id)
    .eq("slug", chapterSlug)
    .maybeSingle();

  if (!chapter) {
    // Check chapter_slug_redirects for a 308 permanent redirect (graceful if migration pending).
    const { data: redirectRow, error: redErr } = await supabase
      .from("chapter_slug_redirects")
      .select("chapter_id")
      .eq("paper_id", paper.id)
      .eq("old_slug", chapterSlug)
      .maybeSingle();

    if (!redErr && redirectRow?.chapter_id) {
      const { data: targetChapter } = await supabase
        .from("chapters")
        .select("slug, published")
        .eq("id", redirectRow.chapter_id)
        .maybeSingle();

      if (targetChapter && (targetChapter.published || isAdmin)) {
        const suffix = subTab ? `/${subTab}` : "";
        return {
          status: "redirect",
          redirectTo: `/courses/${course.slug}/${paper.slug}/${targetChapter.slug}${suffix}`,
        };
      }
    }

    return { status: "not_found" };
  }

  if (!chapter.published && !isAdmin) {
    return { status: "not_found" };
  }

  // Query tab availability (RLS automatically hides unpublished rows for anon/students).
  const [noteRes, qRes, fRes] = await Promise.all([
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
  ]);

  const noteRow = noteRes.error ? null : noteRes.data;
  const qRows = qRes.error ? [] : (qRes.data ?? []);
  const fRows = fRes.error ? [] : (fRes.data ?? []);

  const pubQuestions = qRows.filter((q) => q.published).length;
  const pubFormats = fRows.filter((f) => f.published).length;
  const isDraftPreview = !course.published || !paper.published || !chapter.published;

  if (isDraftPreview) noStore();

  return {
    status: "ok",
    ctx: {
      course,
      paper,
      chapter,
      isAdmin,
      hasSignedInUser: Boolean(user),
      isDraftPreview,
      tabs: {
        hasNote: Boolean(noteRow && (noteRow.published || isAdmin)),
        noteIsDraft: Boolean(noteRow && !noteRow.published),
        questionsCount: isAdmin ? qRows.length : pubQuestions,
        hasDraftQuestions: isAdmin && qRows.some((q) => !q.published),
        formatsCount: isAdmin ? fRows.length : pubFormats,
        hasDraftFormats: isAdmin && fRows.some((f) => !f.published),
      },
      basePath: `/courses/${course.slug}/${paper.slug}/${chapter.slug}`,
    },
  };
}
