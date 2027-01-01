import { NextResponse, type NextRequest } from "next/server";
import { authenticateApiRequest } from "@/lib/api/auth";
import { apiError } from "@/lib/api/helpers";

/**
 * GET /api/v1/courses
 * Read-only list of courses (helps Muse discover course_id & slugs).
 * Scope: `courses:read` (or `chapters:read` / `admin:*`).
 */
export async function GET(request: NextRequest) {
  const auth = await authenticateApiRequest(request, "courses:read");
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.admin
    .from("courses")
    .select("id, slug, name, short_name, stage_label, summary, has_groups, sort_order, published, updated_at")
    .order("sort_order", { ascending: true });

  if (error) return apiError(500, "db_error", error.message);

  return NextResponse.json({
    resource: "courses",
    total: (data ?? []).length,
    items: data ?? [],
  });
}
