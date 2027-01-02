import { NextResponse, type NextRequest } from "next/server";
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
 * GET /api/v1/contributor_points?user_id=<uuid>
 * Lists append-only contributor_points ledger entries.
 * Scope: `contributors:read` (or `contributors:write` / `admin:*`).
 */
export async function GET(request: NextRequest) {
  const auth = await authenticateApiRequest(request, "contributors:read");
  if (!auth.ok) return auth.response;

  const sp = request.nextUrl.searchParams;
  const userId = (sp.get("user_id") ?? "").trim();
  const page = Math.max(1, Number.parseInt(sp.get("page") ?? "1", 10) || 1);
  const pageSize = Math.max(
    1,
    Math.min(100, Number.parseInt(sp.get("page_size") ?? "50", 10) || 50)
  );
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let q = auth.admin
    .from("contributor_points")
    .select("id, user_id, points, reason, ref_id, created_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, to);

  if (userId) {
    if (!isUuid(userId)) {
      return apiError(422, "validation_error", "Invalid user_id UUID.", {
        user_id: "Must be a valid UUID.",
      });
    }
    q = q.eq("user_id", userId);
  }

  const { data, count, error } = await q;
  if (error) return apiError(500, "db_error", error.message);

  return NextResponse.json({
    resource: "contributor_points",
    page,
    page_size: pageSize,
    total: count ?? 0,
    items: data ?? [],
  });
}

/**
 * POST /api/v1/contributor_points
 * Appends a positive or negative entry to the contributor_points ledger (idempotent!).
 * Scope: `contributors:write` (or `admin:*`).
 */
export async function POST(request: NextRequest) {
  const auth = await authenticateApiRequest(request, "contributors:write");
  if (!auth.ok) return auth.response;

  const parsed = await parseJsonBody(request);
  if (!parsed.ok) return parsed.response;

  const userId = typeof parsed.body.user_id === "string" ? parsed.body.user_id.trim() : "";
  const points =
    typeof parsed.body.points === "number" && Number.isFinite(parsed.body.points)
      ? Math.round(parsed.body.points)
      : 0;
  const reason = typeof parsed.body.reason === "string" ? parsed.body.reason.trim().slice(0, 80) : "";
  const refId =
    typeof parsed.body.ref_id === "string" && parsed.body.ref_id.trim()
      ? parsed.body.ref_id.trim().slice(0, 120)
      : null;

  const fields: Record<string, string> = {};
  if (!isUuid(userId)) fields.user_id = "Valid user UUID is required.";
  if (points === 0 || Math.abs(points) > 500) {
    fields.points = "Must be a non-zero integer between -500 and 500.";
  }
  if (reason.length < 3) fields.reason = "Reason (3–80 chars) is required.";
  if (Object.keys(fields).length > 0) {
    return apiError(422, "validation_error", "Validation failed.", fields);
  }

  return runWithIdempotency(auth.admin, auth.key, request, parsed.body, async () => {
    const { data, error } = await auth.admin
      .from("contributor_points")
      .insert({ user_id: userId, points, reason, ref_id: refId })
      .select("id, user_id, points, reason, ref_id, created_at")
      .single();

    if (error) {
      if (error.code === "23505") {
        return {
          status: 409,
          body: {
            error: { code: "duplicate_award", message: "Points already awarded for this reference." },
          },
        };
      }
      return { status: 500, body: { error: { code: "db_error", message: error.message } } };
    }

    revalidateContentCaches();
    await logApiAudit(
      auth.admin,
      auth.key,
      "api.contributor_points.create",
      "contributor_points",
      data.id,
      `${points > 0 ? "+" : ""}${points} pts (${reason}) for user ${userId}`,
      { user_id: userId, points, reason, ref_id: refId },
      { request, resourceTitle: `${points > 0 ? "+" : ""}${points} pts (${reason})` }
    );

    return { status: 201, body: { resource: "contributor_points", item: data } };
  });
}
