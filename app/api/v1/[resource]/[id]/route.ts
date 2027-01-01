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

type RouteCtx = { params: Promise<{ resource: string; id: string }> };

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

  const auth = await authenticateApiRequest(request, getResourceScope(resource, "write"));
  if (!auth.ok) return auth.response;

  const parsed = await parseJsonBody(request);
  if (!parsed.ok) return parsed.response;

  const out = await patchResource(auth.admin, resource, id, parsed.body, auth.key.createdBy);
  if (out.status >= 200 && out.status < 300) {
    revalidateContentCaches(out.chapterIdForRevalidate);
    await logApiAudit(
      auth.admin,
      auth.key,
      `api.${resource}.update`,
      resource,
      out.auditTargetId ?? id,
      out.auditSummary ?? `Updated ${resource} via API`
    );
  }
  return Response.json(out.body, { status: out.status });
}
