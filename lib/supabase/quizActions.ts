"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { createClient } from "./server";
import { recordUserAuditLog } from "./audit";
import { computeFieldDiff, snapshotForCreate, snapshotForDelete } from "@/lib/audit";
import { PUBLIC_CACHE_TAG } from "./publicCache";
import {
  isQuizDifficulty,
  normalizeQuizOptions,
  parseBulkQuizText,
} from "@/lib/quiz";
import { sanitizeStudyHtml } from "@/lib/sanitizeStudyNote";
import { isUuid } from "@/lib/validation";

export type QuizActionResult = {
  ok?: boolean;
  error?: string;
  message?: string;
  tableMissing?: boolean;
};

export type SubmitQuizResult = {
  ok?: boolean;
  error?: string;
  tableMissing?: boolean;
  isCorrect?: boolean;
  correctIndex?: number;
  explanationHtml?: string;
  marks?: number;
};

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

function isMissingQuizTable(msg: string, code?: string) {
  return (
    code === "42P01" ||
    code === "PGRST202" ||
    msg.includes("quiz_questions") ||
    msg.includes("quiz_attempts") ||
    msg.includes("submit_quiz_answer")
  );
}

function revalidateQuizPaths(chapterId: string) {
  revalidateTag(PUBLIC_CACHE_TAG, { expire: 0 });
  revalidatePath(`/admin/chapters/${chapterId}`);
  revalidatePath("/admin/audit");
  revalidatePath("/mistakes");
}

/* ============================ STUDENT ACTION ============================ */

export async function submitQuizAnswerAction(
  quizQuestionId: string,
  selectedIndex: number
): Promise<SubmitQuizResult> {
  if (!isUuid(quizQuestionId)) {
    return { error: "Invalid quiz question ID." };
  }
  if (!Number.isInteger(selectedIndex) || selectedIndex < 0 || selectedIndex > 3) {
    return { error: "Please choose one option (A–D)." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Please sign in to submit quiz answers." };
  }

  const { data, error } = await supabase.rpc("submit_quiz_answer", {
    p_quiz_question_id: quizQuestionId,
    p_selected_index: selectedIndex,
  });

  if (error) {
    if (isMissingQuizTable(error.message, error.code)) {
      return {
        tableMissing: true,
        error: "Quiz mode is being set up. Run the quiz migration to enable grading.",
      };
    }
    return { error: error.message };
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row) {
    return { error: "Could not evaluate your answer." };
  }

  revalidatePath("/mistakes");
  return {
    ok: true,
    isCorrect: Boolean(row.is_correct),
    correctIndex: Number(row.correct_index),
    explanationHtml: String(row.explanation_html ?? ""),
    marks: Number(row.marks ?? 1),
  };
}

/* ============================ ADMIN ACTIONS ============================ */

export async function saveQuizQuestionAction(input: {
  id?: string;
  chapterId: string;
  questionHtml: string;
  options: string[];
  correctIndex: number;
  explanationHtml: string;
  difficulty: string;
  marks: number;
  source: string;
  published: boolean;
}): Promise<QuizActionResult> {
  try {
    const { supabase, user, actorName } = await requireAdmin();
    if (!isUuid(input.chapterId)) return { error: "Invalid chapter ID." };

    const opts = normalizeQuizOptions(input.options);
    if (!opts) return { error: "All 4 options (A, B, C, D) are required." };

    if (!Number.isInteger(input.correctIndex) || input.correctIndex < 0 || input.correctIndex > 3) {
      return { error: "Select the correct option (A–D)." };
    }

    const qHtml = sanitizeStudyHtml(input.questionHtml ?? "");
    if (!qHtml) return { error: "Question text is required." };

    const eHtml = input.explanationHtml?.trim()
      ? sanitizeStudyHtml(input.explanationHtml)
      : "";

    const difficulty = isQuizDifficulty(input.difficulty) ? input.difficulty : "medium";
    const marks = Math.max(1, Math.min(5, Math.round(Number(input.marks) || 1)));
    const source = (input.source ?? "").trim().slice(0, 120);

    if (input.id) {
      if (!isUuid(input.id)) return { error: "Invalid question ID." };
      const { data: before } = await supabase
        .from("quiz_questions")
        .select("*")
        .eq("id", input.id)
        .maybeSingle();
      const { data: updated, error } = await supabase
        .from("quiz_questions")
        .update({
          question_html: qHtml,
          options: opts,
          correct_index: input.correctIndex,
          explanation_html: eHtml,
          difficulty,
          marks,
          source,
          published: Boolean(input.published),
        })
        .eq("id", input.id)
        .select("*")
        .single();

      if (error) {
        if (isMissingQuizTable(error.message, error.code)) {
          return { tableMissing: true, error: "Run the quiz migration first." };
        }
        return { error: error.message };
      }

      await recordUserAuditLog({
        userId: user.id,
        userEmail: user.email,
        userName: actorName,
        role: "admin",
        action: "update",
        resourceType: "quiz_question",
        resourceId: input.id,
        resourceTitle: source || "Quiz MCQ",
        changes: computeFieldDiff(
          before as unknown as Record<string, unknown>,
          updated as unknown as Record<string, unknown>
        ),
      });

      revalidateQuizPaths(input.chapterId);
      return { ok: true, message: "Quiz question updated." };
    }

    const { data: last } = await supabase
      .from("quiz_questions")
      .select("sort_order")
      .eq("chapter_id", input.chapterId)
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();

    const nextOrder = (last?.sort_order ?? 0) + 1;

    const { data: created, error } = await supabase
      .from("quiz_questions")
      .insert({
        chapter_id: input.chapterId,
        question_html: qHtml,
        options: opts,
        correct_index: input.correctIndex,
        explanation_html: eHtml,
        difficulty,
        marks,
        source,
        published: Boolean(input.published),
        sort_order: nextOrder,
        created_by: user.id,
      })
      .select("*")
      .single();

    if (error) {
      if (isMissingQuizTable(error.message, error.code)) {
        return { tableMissing: true, error: "Run the quiz migration first." };
      }
      return { error: error.message };
    }

    await recordUserAuditLog({
      userId: user.id,
      userEmail: user.email,
      userName: actorName,
      role: "admin",
      action: "create",
      resourceType: "quiz_question",
      resourceId: created?.id ?? null,
      resourceTitle: source || "Quiz MCQ",
      changes: created ? snapshotForCreate(created as unknown as Record<string, unknown>) : {},
    });

    revalidateQuizPaths(input.chapterId);
    return { ok: true, message: "Quiz question added." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not save quiz question." };
  }
}

export async function bulkCreateQuizQuestionsAction(input: {
  chapterId: string;
  rawText: string;
  published: boolean;
}): Promise<QuizActionResult & { insertedCount?: number; parseErrors?: string[] }> {
  try {
    const { supabase, user, actorName } = await requireAdmin();
    if (!isUuid(input.chapterId)) return { error: "Invalid chapter ID." };

    const parsed = parseBulkQuizText(input.rawText);
    if (parsed.questions.length === 0) {
      return {
        error: parsed.errors[0] ?? "No valid questions found in pasted text.",
        parseErrors: parsed.errors,
      };
    }

    const { data: last } = await supabase
      .from("quiz_questions")
      .select("sort_order")
      .eq("chapter_id", input.chapterId)
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();

    const baseOrder = (last?.sort_order ?? 0) + 1;

    const rows = parsed.questions.map((q, idx) => ({
      chapter_id: input.chapterId,
      question_html: sanitizeStudyHtml(q.questionHtml) || `<p>${q.questionHtml}</p>`,
      options: q.options,
      correct_index: q.correctIndex,
      explanation_html: q.explanationHtml ? sanitizeStudyHtml(q.explanationHtml) : "",
      difficulty: q.difficulty,
      marks: q.marks,
      source: q.source,
      published: Boolean(input.published),
      sort_order: baseOrder + idx,
      created_by: user.id,
    }));

    const { error } = await supabase.from("quiz_questions").insert(rows);
    if (error) {
      if (isMissingQuizTable(error.message, error.code)) {
        return { tableMissing: true, error: "Run the quiz migration first." };
      }
      return { error: error.message };
    }

    await recordUserAuditLog({
      userId: user.id,
      userEmail: user.email,
      userName: actorName,
      role: "admin",
      action: "create",
      resourceType: "quiz_question",
      resourceId: input.chapterId,
      resourceTitle: `Bulk imported ${rows.length} MCQs`,
      changes: { count: rows.length, published: Boolean(input.published) },
    });

    revalidateQuizPaths(input.chapterId);
    const partialMsg =
      parsed.errors.length > 0
        ? ` (${parsed.errors.length} block${parsed.errors.length === 1 ? "" : "s"} skipped)`
        : "";
    return {
      ok: true,
      insertedCount: rows.length,
      parseErrors: parsed.errors,
      message: `Added ${rows.length} quiz ${rows.length === 1 ? "question" : "questions"}${partialMsg}.`,
    };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Bulk import failed." };
  }
}

export async function toggleQuizQuestionPublishedAction(
  id: string,
  chapterId: string,
  published: boolean
): Promise<QuizActionResult> {
  try {
    const { supabase, user, actorName } = await requireAdmin();
    if (!isUuid(id)) return { error: "Invalid question ID." };
    const { error } = await supabase
      .from("quiz_questions")
      .update({ published })
      .eq("id", id);
    if (error) return { error: error.message };
    await recordUserAuditLog({
      userId: user.id,
      userEmail: user.email,
      userName: actorName,
      role: "admin",
      action: published ? "publish" : "unpublish",
      resourceType: "quiz_question",
      resourceId: id,
      resourceTitle: "Quiz MCQ",
      changes: { published: { old: !published, new: published } },
    });
    revalidateQuizPaths(chapterId);
    return { ok: true, message: published ? "Published." : "Moved to draft." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not update status." };
  }
}

export async function deleteQuizQuestionAction(
  id: string,
  chapterId: string
): Promise<QuizActionResult> {
  try {
    const { supabase, user, actorName } = await requireAdmin();
    if (!isUuid(id)) return { error: "Invalid question ID." };
    const { data: before } = await supabase
      .from("quiz_questions")
      .select("id, chapter_id, source, difficulty, marks, published")
      .eq("id", id)
      .maybeSingle();
    const { error } = await supabase.from("quiz_questions").delete().eq("id", id);
    if (error) return { error: error.message };
    await recordUserAuditLog({
      userId: user.id,
      userEmail: user.email,
      userName: actorName,
      role: "admin",
      action: "delete",
      resourceType: "quiz_question",
      resourceId: id,
      resourceTitle: before?.source || "Quiz MCQ",
      changes: before ? snapshotForDelete(before as unknown as Record<string, unknown>) : {},
    });
    revalidateQuizPaths(chapterId);
    return { ok: true, message: "Quiz question deleted." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not delete question." };
  }
}
