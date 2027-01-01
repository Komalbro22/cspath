"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "./server";
import {
  computeProgressTransition,
  isProgressStatus,
  type ChapterProgressStatus,
} from "@/lib/progress";
import { isUuid } from "@/lib/validation";

export type ProgressActionResult = {
  ok?: boolean;
  error?: string;
  tableMissing?: boolean;
  status?: ChapterProgressStatus;
  nextRevisionDueAt?: string | null;
  revisionCount?: number;
};

export async function setChapterProgressAction(
  chapterId: string,
  nextStatusRaw: string,
  chapterPath?: string
): Promise<ProgressActionResult> {
  if (!isUuid(chapterId)) {
    return { error: "Invalid chapter ID." };
  }
  if (!isProgressStatus(nextStatusRaw)) {
    return { error: "Invalid progress status." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Please sign in to track your progress." };
  }

  const { data: existing, error: fetchErr } = await supabase
    .from("chapter_progress")
    .select("status, first_completed_at, last_revised_at, next_revision_due_at, revision_count")
    .eq("user_id", user.id)
    .eq("chapter_id", chapterId)
    .maybeSingle();

  if (fetchErr) {
    if (fetchErr.code === "42P01" || fetchErr.message.includes("chapter_progress")) {
      return {
        tableMissing: true,
        error: "Progress tracking is being set up. Run the chapter_progress migration to enable saving.",
      };
    }
    return { error: fetchErr.message };
  }

  const transition = computeProgressTransition(
    nextStatusRaw,
    existing
      ? {
          status: existing.status,
          first_completed_at: existing.first_completed_at,
          last_revised_at: existing.last_revised_at,
          next_revision_due_at: existing.next_revision_due_at,
          revision_count: existing.revision_count,
        }
      : null
  );

  const { error: upsertErr } = await supabase.from("chapter_progress").upsert(
    {
      user_id: user.id,
      chapter_id: chapterId,
      ...transition,
    },
    { onConflict: "user_id,chapter_id" }
  );

  if (upsertErr) {
    if (upsertErr.code === "42501") {
      return { error: "Your account cannot update progress right now." };
    }
    return { error: upsertErr.message };
  }

  revalidatePath("/dashboard");
  if (chapterPath) revalidatePath(chapterPath);

  return {
    ok: true,
    status: transition.status,
    nextRevisionDueAt: transition.next_revision_due_at,
    revisionCount: transition.revision_count,
  };
}
