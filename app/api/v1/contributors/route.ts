import { NextResponse, type NextRequest } from "next/server";
import { authenticateApiRequest } from "@/lib/api/auth";
import { apiError } from "@/lib/api/helpers";

/**
 * GET /api/v1/contributors?period=all_time|month
 * Returns leaderboard aggregate (display name, points, approved count, badge, role — ZERO emails/PII).
 * Scope: `contributors:read` (or `contributors:write` / `admin:*`).
 */
export async function GET(request: NextRequest) {
  const auth = await authenticateApiRequest(request, "contributors:read");
  if (!auth.ok) return auth.response;

  const period =
    request.nextUrl.searchParams.get("period") === "month" ? "month" : "all_time";

  const { data, error } = await auth.admin.rpc("get_contributors_leaderboard", {
    p_period: period,
  });

  if (error) {
    return apiError(500, "db_error", error.message);
  }

  return NextResponse.json({
    resource: "contributors",
    period,
    total: (data ?? []).length,
    items: data ?? [],
  });
}
