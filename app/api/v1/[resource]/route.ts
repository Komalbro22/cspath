import { type NextRequest } from "next/server";
import { authenticateApiRequest } from "@/lib/api/auth";
import {
  apiError,
  logApiAudit,
  parseJsonBody,
  revalidateContentCaches,
  runWithIdempotency,
} from "@/lib/api/helpers";
import {
  createResource,
  getResourceScope,
  isApiResource,
  listResource,
  parseListParams,
} from "@/lib/api/resources";

type RouteCtx = { params: Promise<{ resource: string }> };

export async function GET(request: NextRequest, { params }: RouteCtx) {
  const { resource } = await params;
  if (!isApiResource(resource)) {
    return apiError(404, "unknown_resource", `Unknown API resource: ${resource}`);
  }

  const auth = await authenticateApiRequest(request, getResourceScope(resource, "read"));
  if (!auth.ok) return auth.response;

  const listParams = parseListParams(request.nextUrl);
  const res = await listResource(auth.admin, resource, listParams);
  return Response.json(res.body, { status: res.status });
}

export async function POST(request: NextRequest, { params }: RouteCtx) {
  const { resource } = await params;
  if (!isApiResource(resource)) {
    return apiError(404, "unknown_resource", `Unknown API resource: ${resource}`);
  }

  const auth = await authenticateApiRequest(request, getResourceScope(resource, "write"));
  if (!auth.ok) return auth.response;

  const parsed = await parseJsonBody(request);
  if (!parsed.ok) return parsed.response;

  return runWithIdempotency(auth.admin, auth.key, request, parsed.body, async () => {
    const out = await createResource(auth.admin, resource, parsed.body, auth.key.createdBy);
    if (out.status >= 200 && out.status < 300) {
      revalidateContentCaches(out.chapterIdForRevalidate);
      await logApiAudit(
        auth.admin,
        auth.key,
        `api.${resource}.create`,
        resource,
        out.auditTargetId ?? null,
        out.auditSummary ?? `Created ${resource} via API`,
        {},
        {
          request,
          auditAction: "create",
          resourceTitle: out.auditTitle ?? out.auditSummary ?? resource,
          changes: out.auditChanges,
        }
      );
    }
    return { status: out.status, body: out.body };
  });
}
