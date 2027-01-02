"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { createClient } from "./server";
import { recordUserAuditLog } from "./audit";
import { PUBLIC_CACHE_TAG } from "./publicCache";
import { isUuid, parseYouTubeId } from "@/lib/validation";
import { sanitizePlainText } from "@/lib/contributions";
import type { ActionResult } from "./adminActions";

async function requireModeratorOrAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Authentication required. Please sign in again.");
  }

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role, is_blocked, full_name")
    .eq("id", user.id)
    .maybeSingle();

  if (
    error ||
    !profile ||
    (profile.role !== "admin" && profile.role !== "moderator") ||
    profile.is_blocked
  ) {
    throw new Error("Moderator or admin access required.");
  }

  return {
    supabase,
    user,
    actorName: profile.full_name || user.email || "Moderator",
    actorRole: profile.role,
  };
}

export async function reviewSubmissionAction(
  submissionId: string,
  decision: "approve" | "reject",
  reason = ""
): Promise<ActionResult> {
  try {
    const { supabase, user, actorName, actorRole } = await requireModeratorOrAdmin();
    if (!isUuid(submissionId)) return { error: "Invalid submission ID." };

    const { data: sub } = await supabase
      .from("submissions")
      .select("title, kind, status")
      .eq("id", submissionId)
      .maybeSingle();

    const { error } = await supabase.rpc("admin_review_submission", {
      p_submission_id: submissionId,
      p_decision: decision,
      p_reason: reason.trim().slice(0, 400),
    });

    if (error) return { error: error.message };

    await recordUserAuditLog({
      userId: user.id,
      userEmail: user.email,
      userName: actorName,
      role: actorRole,
      action: decision === "approve" ? "approve" : "reject",
      resourceType: "submission",
      resourceId: submissionId,
      resourceTitle: sub?.title || submissionId,
      changes: {
        status: { old: sub?.status ?? null, new: decision === "approve" ? "approved" : "rejected" },
        ...(sub?.kind ? { kind: sub.kind } : {}),
        ...(reason.trim() ? { reason: reason.trim().slice(0, 400) } : {}),
      },
    });

    revalidateTag(PUBLIC_CACHE_TAG, { expire: 0 });
    revalidatePath("/");
    revalidatePath("/contributors");
    revalidatePath("/dashboard");
    revalidatePath("/admin");
    revalidatePath("/admin/submissions");
    revalidatePath("/admin/logs");
    revalidatePath("/admin/audit");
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
  note = "",
  helpfulReport = false
): Promise<ActionResult> {
  try {
    const { supabase, user, actorName, actorRole } = await requireModeratorOrAdmin();
    if (!isUuid(reportId)) return { error: "Invalid report ID." };

    const { data: rep } = await supabase
      .from("reports")
      .select("item_type, item_id, kind, status")
      .eq("id", reportId)
      .maybeSingle();

    const { error } = await supabase.rpc("admin_resolve_report", {
      p_report_id: reportId,
      p_resolution: resolution,
      p_note: note.trim().slice(0, 400),
      p_helpful_report: resolution === "remove" ? Boolean(helpfulReport) : false,
    });

    if (error) return { error: error.message };

    await recordUserAuditLog({
      userId: user.id,
      userEmail: user.email,
      userName: actorName,
      role: actorRole,
      action: resolution === "keep" ? "approve" : "reject",
      resourceType: "report",
      resourceId: reportId,
      resourceTitle: rep ? `${rep.kind} report (${rep.item_type})` : reportId,
      changes: {
        status: {
          old: rep?.status ?? "open",
          new: resolution === "keep" ? "resolved_kept" : "resolved_removed",
        },
        ...(helpfulReport ? { helpful_report: true } : {}),
        ...(note.trim() ? { note: note.trim().slice(0, 400) } : {}),
      },
    });

    revalidateTag(PUBLIC_CACHE_TAG, { expire: 0 });
    revalidatePath("/");
    revalidatePath("/contributors");
    revalidatePath("/admin");
    revalidatePath("/admin/reports");
    revalidatePath("/admin/submissions");
    revalidatePath("/admin/logs");
    revalidatePath("/admin/audit");
    return {
      ok: true,
      message:
        resolution === "keep"
          ? "Item restored and protected from repeat auto-hiding."
          : helpfulReport
            ? "Item removed and +5 pts awarded for helpful report."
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

export async function submitLectureSuggestionAction(input: {
  chapterId: string;
  youtubeUrl: string;
  title: string;
  facultyName: string;
  reasonNote?: string;
  attemptTag?: string;
}): Promise<ActionResult> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { error: "Please sign in to suggest a lecture." };
    }

    if (!isUuid(input.chapterId)) {
      return { error: "Invalid chapter ID." };
    }

    const rawUrl = (input.youtubeUrl ?? "").trim();
    if (!rawUrl || (!rawUrl.includes("youtube.com") && !rawUrl.includes("youtu.be") && !rawUrl.includes("youtube-nocookie.com"))) {
      return { error: "Please paste a valid youtube.com or youtu.be link." };
    }

    const youtubeId = parseYouTubeId(rawUrl);
    if (!youtubeId) {
      return { error: "Could not extract a valid 11-character YouTube video ID." };
    }

    const title = sanitizePlainText(input.title ?? "", 140);
    const facultyName = sanitizePlainText(input.facultyName ?? "", 120);
    const reasonNote = sanitizePlainText(input.reasonNote ?? "", 400);
    const attemptTag = sanitizePlainText(input.attemptTag ?? "", 40);

    if (title.length < 3) {
      return { error: "Please enter a lecture title (at least 3 characters)." };
    }
    if (facultyName.length < 2) {
      return { error: "Please enter the faculty or YouTube channel name." };
    }

    const { error } = await supabase.rpc("submit_lecture_suggestion", {
      p_chapter_id: input.chapterId,
      p_youtube_id: youtubeId,
      p_title: title,
      p_faculty_name: facultyName,
      p_reason_note: reasonNote,
      p_attempt_tag: attemptTag,
    });

    if (error) {
      if (error.code === "PGRST202" || error.message.includes("submit_lecture_suggestion")) {
        return {
          error: "Lecture suggestions are being set up. Run the PR A migration first.",
        };
      }
      return { error: error.message };
    }

    revalidatePath("/admin");
    revalidatePath("/admin/submissions");
    revalidatePath("/dashboard");
    revalidatePath("/contribute");
    return {
      ok: true,
      message: "Thank you! Your suggestion is queued for review. Once approved, it will go live with your name credited.",
    };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Could not submit lecture suggestion.",
    };
  }
}
