import { NextResponse, type NextRequest } from "next/server";
import { authenticateApiRequest } from "@/lib/api/auth";
import { apiError } from "@/lib/api/helpers";

/**
 * GET /api/v1/reports
 * Lists reported content items (zero emails / PII exposed).
 * Scope: `reports:read` (or `reports:write` / `admin:*`).
 */
export async function GET(request: NextRequest) {
  const auth = await authenticateApiRequest(request, "reports:read");
  if (!auth.ok) return auth.response;

  const sp = request.nextUrl.searchParams;
  const status = (sp.get("status") ?? "open").trim();
  const kind = (sp.get("kind") ?? "all").trim();
  const page = Math.max(1, Number.parseInt(sp.get("page") ?? "1", 10) || 1);
  const pageSize = Math.max(
    1,
    Math.min(100, Number.parseInt(sp.get("page_size") ?? "25", 10) || 25)
  );
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let q = auth.admin
    .from("reports")
    .select(
      "id, reporter_id, item_type, item_id, kind, details, status, resolution_note, resolved_by, resolved_at, created_at",
      { count: "exact" }
    )
    .order("created_at", { ascending: false })
    .range(from, to);

  if (status === "open" || status === "resolved_kept" || status === "resolved_removed") {
    q = q.eq("status", status);
  }
  if (kind === "copyright" || kind === "error" || kind === "spam" || kind === "other") {
    q = q.eq("kind", kind);
  }

  const { data, count, error } = await q;
  if (error) {
    return apiError(500, "db_error", error.message);
  }

  return NextResponse.json({
    resource: "reports",
    page,
    page_size: pageSize,
    total: count ?? 0,
    items: data ?? [],
  });
}
