import { NextResponse, type NextRequest } from "next/server";
import { authenticateApiRequest } from "@/lib/api/auth";
import { apiError } from "@/lib/api/helpers";
import { isUuid } from "@/lib/validation";

/**
 * GET /api/v1/submissions
 * Lists community submissions (lecture suggestions, PDFs, links).
 * Zero emails / PII exposed — display name only!
 * Scope: `submissions:read` (or `submissions:write` / `admin:*`).
 */
export async function GET(request: NextRequest) {
  const auth = await authenticateApiRequest(request, "submissions:read");
  if (!auth.ok) return auth.response;

  const sp = request.nextUrl.searchParams;
  const status = (sp.get("status") ?? "pending").trim();
  const kind = (sp.get("kind") ?? "all").trim();
  const flaggedOnly = sp.get("flagged_spam") === "true";
  const chapterId = (sp.get("chapter_id") ?? "").trim();
  const page = Math.max(1, Number.parseInt(sp.get("page") ?? "1", 10) || 1);
  const pageSize = Math.max(
    1,
    Math.min(100, Number.parseInt(sp.get("page_size") ?? "25", 10) || 25)
  );
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let q = auth.admin
    .from("submissions")
    .select(
      "id, user_id, chapter_id, kind, title, source_url, original_filename, file_size_bytes, youtube_id, faculty_name, reason_note, attempt_tag, flagged_spam, created_lecture_id, ownership_confirmed, source_attribution, status, rejection_reason, reviewed_by, reviewed_at, created_at, updated_at",
      { count: "exact" }
    )
    .order("created_at", { ascending: false })
    .range(from, to);

  if (status === "pending" || status === "approved" || status === "rejected" || status === "hidden") {
    q = q.eq("status", status);
  }
  if (kind === "pdf" || kind === "link" || kind === "lecture") {
    q = q.eq("kind", kind);
  }
  if (flaggedOnly) {
    q = q.eq("flagged_spam", true);
  }
  if (chapterId) {
    if (!isUuid(chapterId)) {
      return apiError(422, "validation_error", "Invalid chapter_id UUID.", {
        chapter_id: "Must be a valid UUID.",
      });
    }
    q = q.eq("chapter_id", chapterId);
  }

  const { data, count, error } = await q;
  if (error) {
    return apiError(500, "db_error", error.message);
  }

  // Enrich with safe display_name only (NEVER email)
  const userIds = Array.from(new Set((data ?? []).map((s) => s.user_id).filter(Boolean)));
  const nameMap = new Map<string, string>();
  if (userIds.length > 0) {
    const { data: profiles } = await auth.admin
      .from("profiles")
      .select("id, full_name")
      .in("id", userIds);
    for (const p of profiles ?? []) {
      nameMap.set(p.id, p.full_name?.trim() || "CS Student");
    }
  }

  const items = (data ?? []).map((s) => ({
    ...s,
    contributor_name: nameMap.get(s.user_id) ?? "CS Student",
  }));

  return NextResponse.json({
    resource: "submissions",
    page,
    page_size: pageSize,
    total: count ?? 0,
    items,
  });
}
