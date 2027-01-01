import { NextResponse, type NextRequest } from "next/server";
import { authenticateApiRequest } from "@/lib/api/auth";
import { apiError } from "@/lib/api/helpers";
import { isUuid } from "@/lib/validation";

/**
 * GET /api/v1/papers?course_id=<uuid>
 * Read-only list of papers (helps Muse discover paper_id before creating/listing chapters).
 * Scope: `courses:read` (or `admin:*`).
 */
export async function GET(request: NextRequest) {
  const auth = await authenticateApiRequest(request, "courses:read");
  if (!auth.ok) return auth.response;

  const courseId = (request.nextUrl.searchParams.get("course_id") ?? "").trim();
  let q = auth.admin
    .from("papers")
    .select("id, course_id, slug, code, title, group_number, group_name, paper_type, is_elective, option_number, sort_order, published, updated_at")
    .order("sort_order", { ascending: true });

  if (courseId) {
    if (!isUuid(courseId)) {
      return apiError(422, "validation_error", "Invalid course_id UUID.", {
        course_id: "Must be a valid UUID.",
      });
    }
    q = q.eq("course_id", courseId);
  }

  const { data, error } = await q;
  if (error) return apiError(500, "db_error", error.message);

  return NextResponse.json({
    resource: "papers",
    total: (data ?? []).length,
    items: data ?? [],
  });
}
