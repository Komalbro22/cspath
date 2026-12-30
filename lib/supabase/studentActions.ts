"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "./server";
import type { RemovalReason } from "./types";

export interface SaveSubjectsPayload {
  fullName: string;
  courseId: string;
  groups: (1 | 2)[];
  attemptId: string | null;
  dailyHours: number;
  compulsoryRemovals: { paper_id: string; reason: RemovalReason }[];
  electiveChoices: {
    slot_id: string;
    paper_id: string | null;
    reason: RemovalReason | null;
  }[];
}

export async function saveStudentSubjectsAction(
  payload: SaveSubjectsPayload
): Promise<{ error?: string; ok?: boolean }> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { error: "Please sign in again before saving." };
    }

    const { error } = await supabase.rpc("save_student_subjects", {
      p_full_name: payload.fullName,
      p_course_id: payload.courseId,
      p_groups: payload.groups,
      p_attempt_id: payload.attemptId,
      p_daily_hours: payload.dailyHours,
      p_compulsory_removals: payload.compulsoryRemovals,
      p_elective_choices: payload.electiveChoices,
    });

    if (error) {
      return { error: error.message };
    }

    revalidatePath("/dashboard");
    revalidatePath("/onboarding");
    revalidatePath("/settings/subjects");
    return { ok: true };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Could not save your subjects.",
    };
  }
}
