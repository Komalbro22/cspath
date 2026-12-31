"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { createClient } from "./server";
import { PUBLIC_CACHE_TAG } from "./publicCache";
import { isUuid } from "@/lib/validation";
import type { ActionResult } from "./adminActions";

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Authentication required. Please sign in again.");
  }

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

export async function reviewSubmissionAction(
  submissionId: string,
  decision: "approve" | "reject",
  reason = ""
): Promise<ActionResult> {
  try {
    const { supabase } = await requireAdmin();
    if (!isUuid(submissionId)) return { error: "Invalid submission ID." };

    const { error } = await supabase.rpc("admin_review_submission", {
      p_submission_id: submissionId,
      p_decision: decision,
      p_reason: reason.trim().slice(0, 400),
    });

    if (error) return { error: error.message };

    revalidateTag(PUBLIC_CACHE_TAG, { expire: 0 });
    revalidatePath("/");
    revalidatePath("/admin");
    revalidatePath("/admin/submissions");
    revalidatePath("/admin/logs");
    revalidatePath("/admin/analytics");
    revalidatePath("/contribute");
    return {
      ok: true,
      message:
        decision === "approve"
          ? "Submission approved and published to its chapter."
          : "Submission rejected.",
    };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Could not review submission.",
    };
  }
}

export async function resolveReportAction(
  reportId: string,
  resolution: "keep" | "remove",
  note = ""
): Promise<ActionResult> {
  try {
    const { supabase } = await requireAdmin();
    if (!isUuid(reportId)) return { error: "Invalid report ID." };

    const { error } = await supabase.rpc("admin_resolve_report", {
      p_report_id: reportId,
      p_resolution: resolution,
      p_note: note.trim().slice(0, 400),
    });

    if (error) return { error: error.message };

    revalidateTag(PUBLIC_CACHE_TAG, { expire: 0 });
    revalidatePath("/");
    revalidatePath("/admin");
    revalidatePath("/admin/reports");
    revalidatePath("/admin/submissions");
    revalidatePath("/admin/logs");
    return {
      ok: true,
      message:
        resolution === "keep"
          ? "Item restored and protected from repeat auto-hiding."
          : "Item removed from public view.",
    };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Could not resolve report.",
    };
  }
}

export async function submitReportAction(
  itemType: "note" | "lecture" | "submission",
  itemId: string,
  kind: "copyright" | "error" | "spam" | "other",
  details: string
): Promise<ActionResult> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { error: "Please sign in to report content." };
    }

    if (!isUuid(itemId)) {
      return { error: "Invalid item ID." };
    }

    const { error } = await supabase.rpc("create_report", {
      p_item_type: itemType,
      p_item_id: itemId,
      p_kind: kind,
      p_details: details.trim().slice(0, 1000),
    });

    if (error) {
      return { error: error.message };
    }

    revalidatePath("/admin");
    revalidatePath("/admin/reports");
    return {
      ok: true,
      message:
        kind === "copyright"
          ? "Report submitted. If this item had not already been reviewed and restored, it is now hidden pending admin review."
          : "Report submitted for admin review. Thank you.",
    };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Could not submit report.",
    };
  }
}
