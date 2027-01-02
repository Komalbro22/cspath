"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { createClient } from "./server";
import { recordUserAuditLog } from "./audit";
import { computeFieldDiff, snapshotForCreate, snapshotForDelete } from "@/lib/audit";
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
    .select("role, is_blocked, full_name")
    .eq("id", user.id)
    .maybeSingle();

  if (error || !profile || profile.role !== "admin" || profile.is_blocked) {
    throw new Error("Admin access required.");
  }

  return { supabase, user, actorName: profile.full_name || user.email || "Admin" };
}

function revalidateStudyPaths(chapterId: string) {
  revalidateTag(PUBLIC_CACHE_TAG, { expire: 0 });
  revalidatePath("/");
  revalidatePath("/notes");
  revalidatePath("/questions");
  revalidatePath("/sitemap.xml");
  revalidatePath("/admin/audit");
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
    const { supabase, user, actorName } = await requireAdmin();
    if (!isUuid(input.chapterId)) return { error: "Invalid chapter ID." };

    const cleanSlug = slugify(input.slug || input.title);
    if (!cleanSlug) return { error: "Enter a valid slug (letters, numbers, hyphens)." };

    const { data: before } = await supabase
      .from("chapters")
      .select("title, slug, effort_hours, weightage")
      .eq("id", input.chapterId)
      .maybeSingle();

    const { data, error } = await supabase.rpc("admin_update_chapter_slug", {
      p_chapter_id: input.chapterId,
      p_title: input.title.trim(),
      p_new_slug: cleanSlug,
      p_effort_hours: input.effortHours,
      p_weightage: input.weightage,
    });

    if (error) return { error: error.message };

    const result = data as { slug?: string; redirect_saved?: boolean } | null;
    await recordUserAuditLog({
      userId: user.id,
      userEmail: user.email,
      userName: actorName,
      role: "admin",
      action: "update",
      resourceType: "chapter",
      resourceId: input.chapterId,
      resourceTitle: input.title.trim(),
      changes: computeFieldDiff(
        before as Record<string, unknown> | null,
        {
          title: input.title.trim(),
          slug: result?.slug ?? cleanSlug,
          effort_hours: input.effortHours,
          weightage: input.weightage,
        }
      ),
    });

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
    const { supabase, user, actorName } = await requireAdmin();
    if (!isUuid(input.chapterId)) return { error: "Invalid chapter ID." };

    const title = input.title.trim();
    if (title.length < 3) return { error: "Title must be at least 3 characters." };

    const sanitizedHtml = sanitizeStudyHtml(input.rawHtml ?? "");
    if (!sanitizedHtml) {
      return { error: "Study note HTML is empty after sanitization." };
    }

    const { data: before } = await supabase
      .from("study_notes")
      .select("*")
      .eq("chapter_id", input.chapterId)
      .maybeSingle();

    const payload = {
      chapter_id: input.chapterId,
      title: title.slice(0, 160),
      summary: input.summary.trim().slice(0, 320),
      sanitized_html: sanitizedHtml,
      published: Boolean(input.published),
      updated_by: user.id,
    };

    const { data: saved, error } = await supabase
      .from("study_notes")
      .upsert(payload, { onConflict: "chapter_id" })
      .select("*")
      .single();

    if (error) return { error: error.message };

    await recordUserAuditLog({
      userId: user.id,
      userEmail: user.email,
      userName: actorName,
      role: "admin",
      action: before ? "update" : "create",
      resourceType: "study_note",
      resourceId: saved?.id ?? input.chapterId,
      resourceTitle: title.slice(0, 160),
      changes: before
        ? computeFieldDiff(
            before as unknown as Record<string, unknown>,
            (saved ?? payload) as unknown as Record<string, unknown>
          )
        : snapshotForCreate((saved ?? payload) as unknown as Record<string, unknown>),
    });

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
    const { supabase, user, actorName } = await requireAdmin();
    if (!isUuid(chapterId)) return { error: "Invalid chapter ID." };

    const { data: before } = await supabase
      .from("study_notes")
      .select("id, chapter_id, title, published")
      .eq("chapter_id", chapterId)
      .maybeSingle();

    const { error } = await supabase
      .from("study_notes")
      .delete()
      .eq("chapter_id", chapterId);

    if (error) return { error: error.message };

    await recordUserAuditLog({
      userId: user.id,
      userEmail: user.email,
      userName: actorName,
      role: "admin",
      action: "delete",
      resourceType: "study_note",
      resourceId: before?.id ?? chapterId,
      resourceTitle: before?.title || "Study note",
      changes: before ? snapshotForDelete(before as unknown as Record<string, unknown>) : { chapter_id: chapterId },
    });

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
    const { supabase, user, actorName } = await requireAdmin();
    if (!isUuid(input.chapterId)) return { error: "Invalid chapter ID." };

    const qHtml = sanitizeStudyHtml(input.questionHtml ?? "");
    const aHtml = sanitizeStudyHtml(input.answerHtml ?? "");
    if (!qHtml || !aHtml) {
      return { error: "Both question and answer HTML are required." };
    }

    if (input.id) {
      if (!isUuid(input.id)) return { error: "Invalid question ID." };
      const { data: before } = await supabase
        .from("chapter_questions")
        .select("*")
        .eq("id", input.id)
        .maybeSingle();
      const { data: updated, error } = await supabase
        .from("chapter_questions")
        .update({
          question_html: qHtml,
          answer_html: aHtml,
          source: input.source.trim().slice(0, 120),
          attempt: input.attempt.trim().slice(0, 60),
          published: Boolean(input.published),
          updated_by: user.id,
        })
        .eq("id", input.id)
        .select("*")
        .single();
      if (error) return { error: error.message };
      await recordUserAuditLog({
        userId: user.id,
        userEmail: user.email,
        userName: actorName,
        role: "admin",
        action: "update",
        resourceType: "question",
        resourceId: input.id,
        resourceTitle: input.source.trim() || "Practice question",
        changes: computeFieldDiff(
          before as unknown as Record<string, unknown>,
          updated as unknown as Record<string, unknown>
        ),
      });
    } else {
      const { data: last } = await supabase
        .from("chapter_questions")
        .select("sort_order")
        .eq("chapter_id", input.chapterId)
        .order("sort_order", { ascending: false })
        .limit(1)
        .maybeSingle();

      const { data: created, error } = await supabase
        .from("chapter_questions")
        .insert({
          chapter_id: input.chapterId,
          question_html: qHtml,
          answer_html: aHtml,
          source: input.source.trim().slice(0, 120),
          attempt: input.attempt.trim().slice(0, 60),
          sort_order: (last?.sort_order ?? 0) + 1,
          published: Boolean(input.published),
          updated_by: user.id,
        })
        .select("*")
        .single();
      if (error) return { error: error.message };
      await recordUserAuditLog({
        userId: user.id,
        userEmail: user.email,
        userName: actorName,
        role: "admin",
        action: "create",
        resourceType: "question",
        resourceId: created?.id ?? null,
        resourceTitle: input.source.trim() || "Practice question",
        changes: created ? snapshotForCreate(created as unknown as Record<string, unknown>) : {},
      });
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
    const { supabase, user, actorName } = await requireAdmin();
    if (!isUuid(id)) return { error: "Invalid question ID." };
    const { error } = await supabase
      .from("chapter_questions")
      .update({ published })
      .eq("id", id);
    if (error) return { error: error.message };
    await recordUserAuditLog({
      userId: user.id,
      userEmail: user.email,
      userName: actorName,
      role: "admin",
      action: published ? "publish" : "unpublish",
      resourceType: "question",
      resourceId: id,
      resourceTitle: "Practice question",
      changes: { published: { old: !published, new: published } },
    });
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
    const { supabase, user, actorName } = await requireAdmin();
    if (!isUuid(id)) return { error: "Invalid question ID." };
    const { data: before } = await supabase
      .from("chapter_questions")
      .select("id, chapter_id, source, attempt, published")
      .eq("id", id)
      .maybeSingle();
    const { error } = await supabase.from("chapter_questions").delete().eq("id", id);
    if (error) return { error: error.message };
    await recordUserAuditLog({
      userId: user.id,
      userEmail: user.email,
      userName: actorName,
      role: "admin",
      action: "delete",
      resourceType: "question",
      resourceId: id,
      resourceTitle: before?.source || "Practice question",
      changes: before ? snapshotForDelete(before as unknown as Record<string, unknown>) : {},
    });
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
    const { supabase, user, actorName } = await requireAdmin();
    if (!isUuid(input.chapterId)) return { error: "Invalid chapter ID." };

    const title = input.title.trim();
    if (title.length < 3) return { error: "Title must be at least 3 characters." };

    const sanitizedHtml = sanitizeStudyHtml(input.rawHtml ?? "");
    if (!sanitizedHtml) {
      return { error: "Format HTML is empty after sanitization." };
    }

    if (input.id) {
      if (!isUuid(input.id)) return { error: "Invalid format ID." };
      const { data: before } = await supabase
        .from("chapter_formats")
        .select("*")
        .eq("id", input.id)
        .maybeSingle();
      const { data: updated, error } = await supabase
        .from("chapter_formats")
        .update({
          title: title.slice(0, 160),
          summary: input.summary.trim().slice(0, 320),
          sanitized_html: sanitizedHtml,
          published: Boolean(input.published),
          updated_by: user.id,
        })
        .eq("id", input.id)
        .select("*")
        .single();
      if (error) return { error: error.message };
      await recordUserAuditLog({
        userId: user.id,
        userEmail: user.email,
        userName: actorName,
        role: "admin",
        action: "update",
        resourceType: "format",
        resourceId: input.id,
        resourceTitle: title.slice(0, 160),
        changes: computeFieldDiff(
          before as unknown as Record<string, unknown>,
          updated as unknown as Record<string, unknown>
        ),
      });
    } else {
      const { data: last } = await supabase
        .from("chapter_formats")
        .select("sort_order")
        .eq("chapter_id", input.chapterId)
        .order("sort_order", { ascending: false })
        .limit(1)
        .maybeSingle();

      const { data: created, error } = await supabase
        .from("chapter_formats")
        .insert({
          chapter_id: input.chapterId,
          title: title.slice(0, 160),
          summary: input.summary.trim().slice(0, 320),
          sanitized_html: sanitizedHtml,
          sort_order: (last?.sort_order ?? 0) + 1,
          published: Boolean(input.published),
          updated_by: user.id,
        })
        .select("*")
        .single();
      if (error) return { error: error.message };
      await recordUserAuditLog({
        userId: user.id,
        userEmail: user.email,
        userName: actorName,
        role: "admin",
        action: "create",
        resourceType: "format",
        resourceId: created?.id ?? null,
        resourceTitle: title.slice(0, 160),
        changes: created ? snapshotForCreate(created as unknown as Record<string, unknown>) : {},
      });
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
    const { supabase, user, actorName } = await requireAdmin();
    if (!isUuid(id)) return { error: "Invalid format ID." };
    const { data: before } = await supabase
      .from("chapter_formats")
      .select("title")
      .eq("id", id)
      .maybeSingle();
    const { error } = await supabase
      .from("chapter_formats")
      .update({ published })
      .eq("id", id);
    if (error) return { error: error.message };
    await recordUserAuditLog({
      userId: user.id,
      userEmail: user.email,
      userName: actorName,
      role: "admin",
      action: published ? "publish" : "unpublish",
      resourceType: "format",
      resourceId: id,
      resourceTitle: before?.title || "Format",
      changes: { published: { old: !published, new: published } },
    });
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
    const { supabase, user, actorName } = await requireAdmin();
    if (!isUuid(id)) return { error: "Invalid format ID." };
    const { data: before } = await supabase
      .from("chapter_formats")
      .select("id, chapter_id, title, published")
      .eq("id", id)
      .maybeSingle();
    const { error } = await supabase.from("chapter_formats").delete().eq("id", id);
    if (error) return { error: error.message };
    await recordUserAuditLog({
      userId: user.id,
      userEmail: user.email,
      userName: actorName,
      role: "admin",
      action: "delete",
      resourceType: "format",
      resourceId: id,
      resourceTitle: before?.title || "Format",
      changes: before ? snapshotForDelete(before as unknown as Record<string, unknown>) : {},
    });
    revalidateStudyPaths(chapterId);
    return { ok: true, message: "Format deleted." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not delete format." };
  }
}
