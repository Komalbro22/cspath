"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { createClient } from "./server";
import { PUBLIC_CACHE_TAG } from "./publicCache";
import { sanitizeStudyHtml } from "@/lib/sanitizeStudyNote";
import { isUuid, slugify } from "@/lib/validation";
import type { ActionResult } from "./adminActions";

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) throw new Error("Authentication required. Please sign in again.");

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role, is_blocked")
    .eq("id", user.id)
    .maybeSingle();

  if (error || !profile || profile.role !== "admin" || profile.is_blocked) {
    throw new Error("Admin access required.");
  }

  return { supabase, user };
}

function revalidateStudyPaths(chapterId: string) {
  revalidateTag(PUBLIC_CACHE_TAG, { expire: 0 });
  revalidatePath("/");
  revalidatePath("/notes");
  revalidatePath("/questions");
  revalidatePath("/sitemap.xml");
  revalidatePath(`/admin/chapters/${chapterId}`);
}

export async function previewSanitizedHtmlAction(
  rawHtml: string
): Promise<{ html?: string; error?: string }> {
  try {
    await requireAdmin();
    return { html: sanitizeStudyHtml(rawHtml ?? "") };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Preview failed." };
  }
}

/* ============================ CHAPTER SLUG UPDATE ============================ */

export async function updateChapterSlugAction(input: {
  chapterId: string;
  paperId: string;
  title: string;
  slug: string;
  effortHours: number;
  weightage: number;
}): Promise<ActionResult & { slug?: string; redirectSaved?: boolean }> {
  try {
    const { supabase } = await requireAdmin();
    if (!isUuid(input.chapterId)) return { error: "Invalid chapter ID." };

    const cleanSlug = slugify(input.slug || input.title);
    if (!cleanSlug) return { error: "Enter a valid slug (letters, numbers, hyphens)." };

    const { data, error } = await supabase.rpc("admin_update_chapter_slug", {
      p_chapter_id: input.chapterId,
      p_title: input.title.trim(),
      p_new_slug: cleanSlug,
      p_effort_hours: input.effortHours,
      p_weightage: input.weightage,
    });

    if (error) return { error: error.message };

    const result = data as { slug?: string; redirect_saved?: boolean } | null;
    revalidateStudyPaths(input.chapterId);
    revalidatePath(`/admin/papers/${input.paperId}`);

    return {
      ok: true,
      slug: result?.slug ?? cleanSlug,
      redirectSaved: Boolean(result?.redirect_saved),
      message: result?.redirect_saved
        ? `Saved! Old URL now permanently redirects (308) to "${result?.slug ?? cleanSlug}".`
        : "Chapter details saved.",
    };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not update chapter." };
  }
}

/* ============================ STUDY NOTE (1 per chapter) ============================ */

export async function saveStudyNoteAction(input: {
  chapterId: string;
  title: string;
  summary: string;
  rawHtml: string;
  published: boolean;
}): Promise<ActionResult & { sanitizedHtml?: string }> {
  try {
    const { supabase, user } = await requireAdmin();
    if (!isUuid(input.chapterId)) return { error: "Invalid chapter ID." };

    const title = input.title.trim();
    if (title.length < 3) return { error: "Title must be at least 3 characters." };

    const sanitizedHtml = sanitizeStudyHtml(input.rawHtml ?? "");
    if (!sanitizedHtml) {
      return { error: "Study note HTML is empty after sanitization." };
    }

    const { error } = await supabase.from("study_notes").upsert(
      {
        chapter_id: input.chapterId,
        title: title.slice(0, 160),
        summary: input.summary.trim().slice(0, 320),
        sanitized_html: sanitizedHtml,
        published: Boolean(input.published),
        updated_by: user.id,
      },
      { onConflict: "chapter_id" }
    );

    if (error) return { error: error.message };
    revalidateStudyPaths(input.chapterId);
    return {
      ok: true,
      sanitizedHtml,
      message: input.published ? "Study note published." : "Study note saved as draft.",
    };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not save study note." };
  }
}

export async function deleteStudyNoteAction(chapterId: string): Promise<ActionResult> {
  try {
    const { supabase } = await requireAdmin();
    if (!isUuid(chapterId)) return { error: "Invalid chapter ID." };

    const { error } = await supabase
      .from("study_notes")
      .delete()
      .eq("chapter_id", chapterId);

    if (error) return { error: error.message };
    revalidateStudyPaths(chapterId);
    return { ok: true, message: "Study note deleted." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not delete study note." };
  }
}

/* ============================ CHAPTER QUESTIONS ============================ */

export async function saveQuestionAction(input: {
  id?: string;
  chapterId: string;
  questionHtml: string;
  answerHtml: string;
  source: string;
  attempt: string;
  published: boolean;
}): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireAdmin();
    if (!isUuid(input.chapterId)) return { error: "Invalid chapter ID." };

    const qHtml = sanitizeStudyHtml(input.questionHtml ?? "");
    const aHtml = sanitizeStudyHtml(input.answerHtml ?? "");
    if (!qHtml || !aHtml) {
      return { error: "Both question and answer HTML are required." };
    }

    if (input.id) {
      if (!isUuid(input.id)) return { error: "Invalid question ID." };
      const { error } = await supabase
        .from("chapter_questions")
        .update({
          question_html: qHtml,
          answer_html: aHtml,
          source: input.source.trim().slice(0, 120),
          attempt: input.attempt.trim().slice(0, 60),
          published: Boolean(input.published),
          updated_by: user.id,
        })
        .eq("id", input.id);
      if (error) return { error: error.message };
    } else {
      const { data: last } = await supabase
        .from("chapter_questions")
        .select("sort_order")
        .eq("chapter_id", input.chapterId)
        .order("sort_order", { ascending: false })
        .limit(1)
        .maybeSingle();

      const { error } = await supabase.from("chapter_questions").insert({
        chapter_id: input.chapterId,
        question_html: qHtml,
        answer_html: aHtml,
        source: input.source.trim().slice(0, 120),
        attempt: input.attempt.trim().slice(0, 60),
        sort_order: (last?.sort_order ?? 0) + 1,
        published: Boolean(input.published),
        updated_by: user.id,
      });
      if (error) return { error: error.message };
    }

    revalidateStudyPaths(input.chapterId);
    return { ok: true, message: input.id ? "Question updated." : "Question added." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not save question." };
  }
}

export async function toggleQuestionPublishedAction(
  id: string,
  chapterId: string,
  published: boolean
): Promise<ActionResult> {
  try {
    const { supabase } = await requireAdmin();
    if (!isUuid(id)) return { error: "Invalid question ID." };
    const { error } = await supabase
      .from("chapter_questions")
      .update({ published })
      .eq("id", id);
    if (error) return { error: error.message };
    revalidateStudyPaths(chapterId);
    return { ok: true, message: published ? "Question published." : "Question moved to draft." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not update status." };
  }
}

export async function deleteQuestionAction(
  id: string,
  chapterId: string
): Promise<ActionResult> {
  try {
    const { supabase } = await requireAdmin();
    if (!isUuid(id)) return { error: "Invalid question ID." };
    const { error } = await supabase.from("chapter_questions").delete().eq("id", id);
    if (error) return { error: error.message };
    revalidateStudyPaths(chapterId);
    return { ok: true, message: "Question deleted." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not delete question." };
  }
}

/* ============================ CHAPTER FORMATS (/formats) ============================ */

export async function saveFormatAction(input: {
  id?: string;
  chapterId: string;
  title: string;
  summary: string;
  rawHtml: string;
  published: boolean;
}): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireAdmin();
    if (!isUuid(input.chapterId)) return { error: "Invalid chapter ID." };

    const title = input.title.trim();
    if (title.length < 3) return { error: "Title must be at least 3 characters." };

    const sanitizedHtml = sanitizeStudyHtml(input.rawHtml ?? "");
    if (!sanitizedHtml) {
      return { error: "Format HTML is empty after sanitization." };
    }

    if (input.id) {
      if (!isUuid(input.id)) return { error: "Invalid format ID." };
      const { error } = await supabase
        .from("chapter_formats")
        .update({
          title: title.slice(0, 160),
          summary: input.summary.trim().slice(0, 320),
          sanitized_html: sanitizedHtml,
          published: Boolean(input.published),
          updated_by: user.id,
        })
        .eq("id", input.id);
      if (error) return { error: error.message };
    } else {
      const { data: last } = await supabase
        .from("chapter_formats")
        .select("sort_order")
        .eq("chapter_id", input.chapterId)
        .order("sort_order", { ascending: false })
        .limit(1)
        .maybeSingle();

      const { error } = await supabase.from("chapter_formats").insert({
        chapter_id: input.chapterId,
        title: title.slice(0, 160),
        summary: input.summary.trim().slice(0, 320),
        sanitized_html: sanitizedHtml,
        sort_order: (last?.sort_order ?? 0) + 1,
        published: Boolean(input.published),
        updated_by: user.id,
      });
      if (error) return { error: error.message };
    }

    revalidateStudyPaths(input.chapterId);
    return { ok: true, message: input.id ? "Format updated." : "Format added." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not save format." };
  }
}

export async function toggleFormatPublishedAction(
  id: string,
  chapterId: string,
  published: boolean
): Promise<ActionResult> {
  try {
    const { supabase } = await requireAdmin();
    if (!isUuid(id)) return { error: "Invalid format ID." };
    const { error } = await supabase
      .from("chapter_formats")
      .update({ published })
      .eq("id", id);
    if (error) return { error: error.message };
    revalidateStudyPaths(chapterId);
    return { ok: true, message: published ? "Format published." : "Format moved to draft." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not update status." };
  }
}

export async function deleteFormatAction(
  id: string,
  chapterId: string
): Promise<ActionResult> {
  try {
    const { supabase } = await requireAdmin();
    if (!isUuid(id)) return { error: "Invalid format ID." };
    const { error } = await supabase.from("chapter_formats").delete().eq("id", id);
    if (error) return { error: error.message };
    revalidateStudyPaths(chapterId);
    return { ok: true, message: "Format deleted." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not delete format." };
  }
}
