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
 * POST /api/v1/reports/:id/resolve
 * Resolves a report ("keep" restores & locks auto-hide; "remove" unpublishes & revokes abuse points).
 * Optional `helpful_report: true` awards +5 pts to reporter when removing.
 * Scope: `reports:write` (or `admin:*`).
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!isUuid(id)) {
    return apiError(422, "validation_error", "Invalid report UUID.", {
      id: "Must be a valid UUID.",
    });
  }

  const auth = await authenticateApiRequest(request, "reports:write");
  if (!auth.ok) return auth.response;

  const parsed = await parseJsonBody(request);
  if (!parsed.ok) return parsed.response;

  const resolution = typeof parsed.body.resolution === "string" ? parsed.body.resolution.trim() : "";
  const note = typeof parsed.body.note === "string" ? parsed.body.note.trim().slice(0, 400) : "";
  const helpfulReport = parsed.body.helpful_report === true;

  if (resolution !== "keep" && resolution !== "remove") {
    return apiError(422, "validation_error", "Validation failed.", {
      resolution: 'Must be "keep" or "remove".',
    });
  }

  return runWithIdempotency(auth.admin, auth.key, request, parsed.body, async () => {
    const admin = auth.admin;
    const { data: rep, error: repErr } = await admin
      .from("reports")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (repErr) {
      return { status: 500, body: { error: { code: "db_error", message: repErr.message } } };
    }
    if (!rep) {
      return { status: 404, body: { error: { code: "not_found", message: "Report not found." } } };
    }

    const { error: updErr } = await admin
      .from("reports")
      .update({
        status: resolution === "keep" ? "resolved_kept" : "resolved_removed",
        resolution_note: note || null,
        resolved_by: auth.key.createdBy,
        resolved_at: new Date().toISOString(),
      })
      .eq("id", id);

    if (updErr) {
      return { status: 500, body: { error: { code: "db_error", message: updErr.message } } };
    }

    let pointsAwarded = 0;
    let pointsRevoked = 0;

    if (resolution === "keep") {
      if (rep.item_type === "note") {
        await admin
          .from("notes")
          .update({ auto_hide_disabled: true, hidden_by_report: false })
          .eq("id", rep.item_id);
      } else if (rep.item_type === "lecture") {
        await admin
          .from("lectures")
          .update({ auto_hide_disabled: true, hidden_by_report: false })
          .eq("id", rep.item_id);
      } else {
        await admin
          .from("submissions")
          .update({ auto_hide_disabled: true, status: "approved" })
          .eq("id", rep.item_id)
          .eq("status", "hidden");
      }
    } else {
      if (rep.item_type === "note") {
        await admin
          .from("notes")
          .update({ published: false, hidden_by_report: false })
          .eq("id", rep.item_id);
      } else if (rep.item_type === "lecture") {
        const { data: lec } = await admin
          .from("lectures")
          .select("suggested_by_user_id")
          .eq("id", rep.item_id)
          .maybeSingle();
        await admin
          .from("lectures")
          .update({ published: false, hidden_by_report: false })
          .eq("id", rep.item_id);
        if (lec?.suggested_by_user_id) {
          await admin.from("contributor_points").insert({
            user_id: lec.suggested_by_user_id,
            points: -10,
            reason: "revoked_removed_content",
            ref_id: rep.item_id,
          });
          pointsRevoked += 10;
        }
      } else {
        const { data: sub } = await admin
          .from("submissions")
          .select("id, user_id, kind, status")
          .eq("id", rep.item_id)
          .maybeSingle();
        await admin
          .from("submissions")
          .update({
            status: "rejected",
            rejection_reason: note || "Removed after report review.",
            reviewed_by: auth.key.createdBy,
            reviewed_at: new Date().toISOString(),
          })
          .eq("id", rep.item_id);
        if (sub && (sub.status === "approved" || sub.status === "hidden")) {
          const penalty = sub.kind === "lecture" ? -10 : -20;
          await admin.from("contributor_points").insert({
            user_id: sub.user_id,
            points: penalty,
            reason: "revoked_removed_content",
            ref_id: sub.id,
          });
          pointsRevoked += Math.abs(penalty);
        }
      }

      if (helpfulReport && rep.reporter_id && rep.reporter_id !== auth.key.createdBy) {
        const { error: ptErr } = await admin.from("contributor_points").insert({
          user_id: rep.reporter_id,
          points: 5,
          reason: "helpful_report",
          ref_id: id,
        });
        if (!ptErr) pointsAwarded = 5;
      }
    }

    revalidateContentCaches();
    await logApiAudit(
      admin,
      auth.key,
      `api.reports.${resolution}`,
      "report",
      id,
      `Resolved ${rep.kind} report on ${rep.item_type}: ${resolution}`,
      { report_id: id, item_type: rep.item_type, item_id: rep.item_id, resolution, helpful_report: helpfulReport, note: note || null, points_awarded: pointsAwarded, points_revoked: pointsRevoked },
      { request, resourceTitle: `${rep.kind} report (${rep.item_type})` }
    );

    return {
      status: 200,
      body: {
        ok: true,
        report_id: id,
        resolution,
        points_awarded: pointsAwarded,
        points_revoked: pointsRevoked,
      },
    };
  });
}
