import "server-only";
import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { PUBLIC_CACHE_TAG } from "@/lib/supabase/publicCache";
import { recordApiAuditLog } from "@/lib/supabase/audit";
import {
  isAuditAction,
  isAuditResourceType,
  type AuditAction,
  type AuditResourceType,
} from "@/lib/audit";
import type { Json } from "@/lib/supabase/types";
import type { AuthenticatedApiKey } from "./auth";
import { sha256Hex, stableJsonStringify } from "./scopes";
import type { createAdminClient } from "@/lib/supabase/adminServer";

export type FieldErrors = Record<string, string>;

export function apiError(
  status: number,
  code: string,
  message: string,
  fieldErrors?: FieldErrors
) {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        ...(fieldErrors && Object.keys(fieldErrors).length > 0 ? { fields: fieldErrors } : {}),
      },
    },
    { status }
  );
}

export function revalidateContentCaches(chapterId?: string) {
  revalidateTag(PUBLIC_CACHE_TAG, { expire: 0 });
  revalidatePath("/");
  revalidatePath("/courses");
  revalidatePath("/notes");
  revalidatePath("/questions");
  revalidatePath("/updates");
  revalidatePath("/updates/rss.xml");
  revalidatePath("/contributors");
  revalidatePath("/admin/submissions");
  revalidatePath("/admin/reports");
  revalidatePath("/admin/audit");
  revalidatePath("/sitemap.xml");
  if (chapterId) {
    revalidatePath(`/admin/chapters/${chapterId}`);
  }
}

function mapLegacyAction(raw: string): AuditAction {
  const lower = raw.toLowerCase();
  if (lower.endsWith(".create")) return "create";
  if (lower.endsWith(".update")) return "update";
  if (lower.endsWith(".delete")) return "delete";
  if (lower.endsWith(".approve")) return "approve";
  if (lower.endsWith(".reject")) return "reject";
  if (lower.endsWith(".keep")) return "approve";
  if (lower.endsWith(".remove")) return "reject";
  if (lower.endsWith(".set_role")) return "role_change";
  if (isAuditAction(lower)) return lower;
  return "other";
}

function mapLegacyResourceType(raw: string): AuditResourceType {
  if (isAuditResourceType(raw)) return raw;
  return "chapter";
}

export async function logApiAudit(
  admin: ReturnType<typeof createAdminClient>,
  key: AuthenticatedApiKey,
  action: string,
  targetType: string,
  targetId: string | null,
  summary: string,
  metadata: Json = {},
  options?: {
    request?: NextRequest;
    auditAction?: AuditAction;
    resourceTitle?: string | null;
    changes?: Record<string, unknown>;
  }
) {
  try {
    await admin.from("admin_logs").insert({
      admin_id: key.createdBy,
      admin_label: `API Key: ${key.name} (${key.keyPrefix})`,
      action,
      target_type: targetType,
      target_id: targetId,
      summary,
      metadata,
    });
  } catch {
    // Best-effort legacy audit log.
  }

  const metaObj =
    metadata && typeof metadata === "object" && !Array.isArray(metadata)
      ? (metadata as Record<string, unknown>)
      : {};

  await recordApiAuditLog({
    key,
    action: options?.auditAction ?? mapLegacyAction(action),
    resourceType: mapLegacyResourceType(targetType),
    resourceId: targetId,
    resourceTitle: options?.resourceTitle ?? summary,
    changes: options?.changes ?? metaObj,
    request: options?.request,
  });
}

export async function parseJsonBody(
  request: NextRequest
): Promise<{ ok: true; body: Record<string, unknown> } | { ok: false; response: NextResponse }> {
  try {
    const raw = await request.json();
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return {
        ok: false,
        response: apiError(400, "invalid_json", "Request body must be a JSON object."),
      };
    }
    return { ok: true, body: raw as Record<string, unknown> };
  } catch {
    return {
      ok: false,
      response: apiError(400, "invalid_json", "Malformed JSON body."),
    };
  }
}

/**
 * Deterministic Idempotency-Key wrapper for POST requests.
 * - No header: runs handler directly.
 * - Header present (8–128 chars):
 *   - First call: runs handler, saves status + JSON body + SHA-256 request_hash.
 *   - Exact replay (same key + same payload): returns saved response with `Idempotent-Replayed: true`.
 *   - Conflict (same key + different payload): returns HTTP 409 Conflict.
 */
export async function runWithIdempotency(
  admin: ReturnType<typeof createAdminClient>,
  key: AuthenticatedApiKey,
  request: NextRequest,
  parsedBody: Record<string, unknown>,
  handler: () => Promise<{ status: number; body: Record<string, unknown> }>
): Promise<NextResponse> {
  const idemKey = request.headers.get("idempotency-key")?.trim() ?? "";
  if (!idemKey) {
    const out = await handler();
    return NextResponse.json(out.body, { status: out.status });
  }

  if (idemKey.length < 8 || idemKey.length > 128) {
    return apiError(
      400,
      "invalid_idempotency_key",
      "Idempotency-Key header must be between 8 and 128 characters."
    );
  }

  const reqHash = sha256Hex(stableJsonStringify(parsedBody));
  const path = request.nextUrl.pathname;

  const { data: existing } = await admin
    .from("api_idempotency_keys")
    .select("request_hash, status_code, response_body")
    .eq("api_key_id", key.id)
    .eq("idempotency_key", idemKey)
    .maybeSingle();

  if (existing) {
    if (existing.request_hash !== reqHash) {
      return apiError(
        409,
        "idempotency_conflict",
        "Idempotency-Key was already used with a different request payload."
      );
    }
    return NextResponse.json(existing.response_body, {
      status: existing.status_code,
      headers: { "Idempotent-Replayed": "true" },
    });
  }

  const out = await handler();

  // Save only deterministic 2xx/4xx responses (never cache transient 5xx failures).
  if (out.status < 500) {
    await admin.from("api_idempotency_keys").insert({
      api_key_id: key.id,
      idempotency_key: idemKey,
      method: "POST",
      path,
      request_hash: reqHash,
      status_code: out.status,
      response_body: out.body as Json,
    });
  }

  return NextResponse.json(out.body, { status: out.status });
}
