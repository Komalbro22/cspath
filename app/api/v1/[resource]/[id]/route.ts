import { type NextRequest } from "next/server";
import { authenticateApiRequest } from "@/lib/api/auth";
import {
  apiError,
  logApiAudit,
  parseJsonBody,
  revalidateContentCaches,
} from "@/lib/api/helpers";
import {
  getResourceById,
  getResourceScope,
  isApiResource,
  patchResource,
} from "@/lib/api/resources";
import { hasScope } from "@/lib/api/scopes";

type RouteCtx = { params: Promise<{ resource: string; id: string }> };

const LECTURE_FRESHNESS_FIELDS = new Set([
  "freshness_status",
  "attempt_label",
  "coverage_note",
]);

const LECTURE_CORE_FIELDS = new Set([
  "title",
  "youtube_url",
  "youtube_id",
  "faculty",
  "duration_minutes",
  "start_seconds",
  "end_seconds",
  "sort_order",
  "published",
]);

export async function GET(request: NextRequest, { params }: RouteCtx) {
  const { resource, id } = await params;
  if (!isApiResource(resource)) {
    return apiError(404, "unknown_resource", `Unknown API resource: ${resource}`);
  }

  const auth = await authenticateApiRequest(request, getResourceScope(resource, "read"));
  if (!auth.ok) return auth.response;

  const res = await getResourceById(auth.admin, resource, id);
  return Response.json(res.body, { status: res.status });
}

export async function PATCH(request: NextRequest, { params }: RouteCtx) {
  const { resource, id } = await params;
  if (!isApiResource(resource)) {
    return apiError(404, "unknown_resource", `Unknown API resource: ${resource}`);
  }

  // For lectures, allow keys holding ANY of lectures:write, lectures:freshness, or lectures:update_notes,
  // then enforce granular per-field scope checks below.
  let auth = await authenticateApiRequest(request, getResourceScope(resource, "write"));
  if (!auth.ok && resource === "lectures" && auth.response.status === 403) {
    const freshnessAuth = await authenticateApiRequest(request, "lectures:freshness");
    if (freshnessAuth.ok) {
      auth = freshnessAuth;
    } else {
      const notesAuth = await authenticateApiRequest(request, "lectures:update_notes");
      if (notesAuth.ok) auth = notesAuth;
    }
  }
  if (!auth.ok) return auth.response;

  const parsed = await parseJsonBody(request);
  if (!parsed.ok) return parsed.response;

  if (resource === "lectures") {
    const keys = Object.keys(parsed.body);
    const touchesFreshness = keys.some((k) => LECTURE_FRESHNESS_FIELDS.has(k));
    const touchesNotes = keys.includes("update_notes");
    const touchesCore = keys.some((k) => LECTURE_CORE_FIELDS.has(k));

    if (touchesCore && !hasScope(auth.key.scopes, "lectures:write")) {
      return apiError(
        403,
        "missing_scope",
        'This API key lacks the "lectures:write" scope required to edit core lecture fields.'
      );
    }
    if (touchesFreshness && !hasScope(auth.key.scopes, "lectures:freshness")) {
      return apiError(
        403,
        "missing_scope",
        'This API key lacks the "lectures:freshness" scope required to update freshness_status, attempt_label, or coverage_note.'
      );
    }
    if (touchesNotes && !hasScope(auth.key.scopes, "lectures:update_notes")) {
      return apiError(
        403,
        "missing_scope",
        'This API key lacks the "lectures:update_notes" scope required to modify update_notes.'
      );
    }
  }

  const out = await patchResource(auth.admin, resource, id, parsed.body, auth.key.createdBy);
  if (out.status >= 200 && out.status < 300) {
    revalidateContentCaches(out.chapterIdForRevalidate);
    await logApiAudit(
      auth.admin,
      auth.key,
      `api.${resource}.update`,
      resource,
      out.auditTargetId ?? id,
      out.auditSummary ?? `Updated ${resource} via API`,
      {},
      {
        request,
        auditAction: "update",
        resourceTitle: out.auditTitle ?? out.auditSummary ?? resource,
        changes: out.auditChanges,
      }
    );
  }
  return Response.json(out.body, { status: out.status });
}
