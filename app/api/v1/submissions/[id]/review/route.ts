import { type NextRequest } from "next/server";
import { authenticateApiRequest } from "@/lib/api/auth";
import {
  apiError,
  logApiAudit,
  parseJsonBody,
  revalidateContentCaches,
  runWithIdempotency,
} from "@/lib/api/helpers";
import { isUuid } from "@/lib/validation";

/**
 * POST /api/v1/submissions/:id/review
 * Approves or rejects a submission.
 * - On approve (kind = 'lecture'): creates published lecture with faculty credit & "Suggested by <name>".
 * - On first approval: awards ledger points (+10 lecture / +20 notes / +5 first bonus) & syncs contributor role.
 * - Blocks self-approval against the API key's owner (created_by).
 * Scope: `submissions:write` (or `admin:*`).
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!isUuid(id)) {
    return apiError(422, "validation_error", "Invalid submission UUID.", {
      id: "Must be a valid UUID.",
    });
  }

  const auth = await authenticateApiRequest(request, "submissions:write");
  if (!auth.ok) return auth.response;

  const parsed = await parseJsonBody(request);
  if (!parsed.ok) return parsed.response;

  const decision = typeof parsed.body.decision === "string" ? parsed.body.decision.trim() : "";
  const reason = typeof parsed.body.reason === "string" ? parsed.body.reason.trim().slice(0, 400) : "";

  if (decision !== "approve" && decision !== "reject") {
    return apiError(422, "validation_error", "Validation failed.", {
      decision: 'Must be "approve" or "reject".',
    });
  }
  if (decision === "reject" && reason.length < 3) {
    return apiError(422, "validation_error", "Validation failed.", {
      reason: "Rejection reason (min 3 characters) is required when rejecting.",
    });
  }

  return runWithIdempotency(auth.admin, auth.key, request, parsed.body, async () => {
    const admin = auth.admin;
    const { data: sub, error: fetchErr } = await admin
      .from("submissions")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (fetchErr) {
      return { status: 500, body: { error: { code: "db_error", message: fetchErr.message } } };
    }
    if (!sub) {
      return { status: 404, body: { error: { code: "not_found", message: "Submission not found." } } };
    }

    // Never allow self-approval for points via the key owner
    if (decision === "approve" && auth.key.createdBy && sub.user_id === auth.key.createdBy) {
      return {
        status: 403,
        body: {
          error: {
            code: "self_approval_forbidden",
            message: "Cannot approve a submission owned by the API key creator.",
          },
        },
      };
    }

    const wasApproved = sub.status === "approved";
    let createdLectureId = sub.created_lecture_id ?? null;

    if (decision === "approve" && sub.kind === "lecture" && !createdLectureId) {
      if (!sub.youtube_id) {
        return {
          status: 422,
          body: { error: { code: "missing_youtube_id", message: "Lecture submission has no valid youtube_id." } },
        };
      }

      const { data: prof } = await admin
        .from("profiles")
        .select("full_name")
        .eq("id", sub.user_id)
        .maybeSingle();

      const { data: lastLec } = await admin
        .from("lectures")
        .select("sort_order")
        .eq("chapter_id", sub.chapter_id)
        .order("sort_order", { ascending: false })
        .limit(1)
        .maybeSingle();

      const { data: newLec, error: lecErr } = await admin
        .from("lectures")
        .insert({
          chapter_id: sub.chapter_id,
          title: sub.title,
          youtube_id: sub.youtube_id,
          faculty: sub.faculty_name || "",
          sort_order: (lastLec?.sort_order ?? 0) + 1,
          published: true,
          suggested_by_user_id: sub.user_id,
          suggested_by_name: prof?.full_name?.trim() || "CS Student",
        })
        .select("id")
        .single();

      if (lecErr) {
        return { status: 500, body: { error: { code: "db_error", message: lecErr.message } } };
      }
      createdLectureId = newLec.id;
    }

    const { data: updated, error: updErr } = await admin
      .from("submissions")
      .update({
        status: decision === "approve" ? "approved" : "rejected",
        rejection_reason: decision === "reject" ? reason : null,
        created_lecture_id: createdLectureId,
        reviewed_by: auth.key.createdBy,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select("id, status, kind, title, chapter_id, created_lecture_id, rejection_reason, reviewed_at")
      .single();

    if (updErr) {
      return { status: 500, body: { error: { code: "db_error", message: updErr.message } } };
    }

    // Award points in append-only ledger on FIRST approval only
    let pointsAwarded = 0;
    if (decision === "approve" && !wasApproved && sub.user_id !== auth.key.createdBy) {
      const basePts = sub.kind === "lecture" ? 10 : 20;
      const baseReason = sub.kind === "lecture" ? "approved_lecture" : "approved_notes";

      const { error: ptErr } = await admin.from("contributor_points").insert({
        user_id: sub.user_id,
        points: basePts,
        reason: baseReason,
        ref_id: id,
      });
      if (!ptErr) pointsAwarded += basePts;

      const { error: bonusErr } = await admin.from("contributor_points").insert({
        user_id: sub.user_id,
        points: 5,
        reason: "first_approved_bonus",
        ref_id: id,
      });
      if (!bonusErr) pointsAwarded += 5;

      // Auto-upgrade student -> contributor -> top_contributor (never touches moderator/admin)
      const [{ data: curProf }, { count: apprCount }, { data: ptRows }] = await Promise.all([
        admin.from("profiles").select("role").eq("id", sub.user_id).maybeSingle(),
        admin
          .from("submissions")
          .select("id", { count: "exact", head: true })
          .eq("user_id", sub.user_id)
          .eq("status", "approved"),
        admin.from("contributor_points").select("points").eq("user_id", sub.user_id),
      ]);

      if (curProf && curProf.role !== "moderator" && curProf.role !== "admin") {
        const totalPts = (ptRows ?? []).reduce((s, r) => s + Number(r.points || 0), 0);
        if (totalPts >= 400) {
          await admin
            .from("profiles")
            .update({ role: "top_contributor", early_access: true })
            .eq("id", sub.user_id);
        } else if ((apprCount ?? 0) >= 1 && curProf.role === "student") {
          await admin.from("profiles").update({ role: "contributor" }).eq("id", sub.user_id);
        }
      }
    }

    revalidateContentCaches(sub.chapter_id);
    await logApiAudit(
      admin,
      auth.key,
      `api.submissions.${decision}`,
      "submission",
      id,
      `${decision === "approve" ? "Approved" : "Rejected"} ${sub.kind} submission "${sub.title}"`,
      { decision, reason: reason || null, created_lecture_id: createdLectureId, points_awarded: pointsAwarded },
      { request, resourceTitle: sub.title }
    );

    return {
      status: 200,
      body: {
        ok: true,
        submission: updated,
        points_awarded: pointsAwarded,
      },
    };
  });
}
