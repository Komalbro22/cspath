import { NextResponse, type NextRequest } from "next/server";
import { authenticateApiRequest } from "@/lib/api/auth";
import { apiError } from "@/lib/api/helpers";
import {
  isAuditAction,
  isAuditActorType,
  isAuditResourceType,
} from "@/lib/audit";

/**
 * GET /api/v1/audit-logs
 * Read-only access to the append-only audit trail.
 * Filters: actor_email, actor_type, api_key_name, action, resource_type, resource_id,
 *          from, to, search, page, page_size (max 100).
 * Scope: `audit:read` (or `admin:*`).
 */
export async function GET(request: NextRequest) {
  const auth = await authenticateApiRequest(request, "audit:read");
  if (!auth.ok) return auth.response;

  const sp = request.nextUrl.searchParams;
  const actorEmail = (sp.get("actor_email") ?? "").trim();
  const actorType = (sp.get("actor_type") ?? "").trim();
  const apiKeyName = (sp.get("api_key_name") ?? "").trim();
  const action = (sp.get("action") ?? "").trim();
  const resourceType = (sp.get("resource_type") ?? "").trim();
  const resourceId = (sp.get("resource_id") ?? "").trim();
  const fromRaw = (sp.get("from") ?? "").trim();
  const toRaw = (sp.get("to") ?? "").trim();
  const search = (sp.get("search") ?? "").trim().slice(0, 120);
  const page = Math.max(1, Number.parseInt(sp.get("page") ?? "1", 10) || 1);
  const pageSize = Math.max(
    1,
    Math.min(100, Number.parseInt(sp.get("page_size") ?? "50", 10) || 50)
  );

  const fields: Record<string, string> = {};
  if (actorType && !isAuditActorType(actorType)) {
    fields.actor_type = "Invalid actor_type.";
  }
  if (action && !isAuditAction(action)) {
    fields.action = "Invalid action.";
  }
  if (resourceType && !isAuditResourceType(resourceType)) {
    fields.resource_type = "Invalid resource_type.";
  }
  if (Object.keys(fields).length > 0) {
    return apiError(422, "validation_error", "Validation failed.", fields);
  }

  let q = auth.admin
    .from("audit_logs")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false });

  if (actorEmail) q = q.eq("actor_email", actorEmail);
  if (actorType && isAuditActorType(actorType)) q = q.eq("actor_type", actorType);
  if (apiKeyName) q = q.eq("api_key_name", apiKeyName);
  if (action && isAuditAction(action)) q = q.eq("action", action);
  if (resourceType) q = q.eq("resource_type", resourceType);
  if (resourceId) q = q.eq("resource_id", resourceId);
  if (fromRaw) {
    const iso = /^\d{4}-\d{2}-\d{2}$/.test(fromRaw) ? `${fromRaw}T00:00:00+05:30` : fromRaw;
    q = q.gte("created_at", iso);
  }
  if (toRaw) {
    const iso = /^\d{4}-\d{2}-\d{2}$/.test(toRaw) ? `${toRaw}T23:59:59+05:30` : toRaw;
    q = q.lte("created_at", iso);
  }
  if (search) {
    const safe = search.replace(/[,()%]/g, " ").trim();
    if (safe) q = q.ilike("resource_title", `%${safe}%`);
  }

  const fromIdx = (page - 1) * pageSize;
  const toIdx = fromIdx + pageSize - 1;
  const { data, count, error } = await q.range(fromIdx, toIdx);

  if (error) {
    if (error.code === "42P01" || error.message.includes("audit_logs")) {
      return apiError(
        503,
        "migration_pending",
        "Run supabase/migrations/20270102000100_lecture_notes_and_audit_logs.sql first."
      );
    }
    return apiError(500, "db_error", error.message);
  }

  return NextResponse.json({
    resource: "audit_logs",
    page,
    page_size: pageSize,
    total: count ?? 0,
    items: data ?? [],
  });
}
