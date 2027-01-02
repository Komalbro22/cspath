import "server-only";
import { headers } from "next/headers";
import type { NextRequest } from "next/server";
import { createAdminClient } from "./adminServer";
import type { Json } from "./types";
import type { AuthenticatedApiKey } from "@/lib/api/auth";
import {
  redactSensitiveFields,
  type AuditAction,
  type AuditActorType,
  type AuditResourceType,
} from "@/lib/audit";

export interface AuditRequestMeta {
  ipAddress: string | null;
  userAgent: string | null;
}

export function extractRequestMetaFromRequest(request: NextRequest | Request): AuditRequestMeta {
  const forwarded = request.headers.get("x-forwarded-for");
  const ip =
    (forwarded ? forwarded.split(",")[0]?.trim() : null) ||
    request.headers.get("x-real-ip")?.trim() ||
    null;
  const ua = request.headers.get("user-agent")?.trim() || null;
  return {
    ipAddress: ip ? ip.slice(0, 120) : null,
    userAgent: ua ? ua.slice(0, 500) : null,
  };
}

export async function extractRequestMetaFromHeaders(): Promise<AuditRequestMeta> {
  try {
    const h = await headers();
    const forwarded = h.get("x-forwarded-for");
    const ip =
      (forwarded ? forwarded.split(",")[0]?.trim() : null) ||
      h.get("x-real-ip")?.trim() ||
      null;
    const ua = h.get("user-agent")?.trim() || null;
    return {
      ipAddress: ip ? ip.slice(0, 120) : null,
      userAgent: ua ? ua.slice(0, 500) : null,
    };
  } catch {
    return { ipAddress: null, userAgent: null };
  }
}

export interface RecordAuditParams {
  actorType: AuditActorType;
  actorId?: string | null;
  actorEmail?: string | null;
  actorName?: string | null;
  apiKeyId?: string | null;
  apiKeyName?: string | null;
  action: AuditAction;
  resourceType: AuditResourceType;
  resourceId?: string | null;
  resourceTitle?: string | null;
  changes?: Record<string, unknown>;
  ipAddress?: string | null;
  userAgent?: string | null;
}

/**
 * Append-only server-side writer for `public.audit_logs`.
 * Uses service_role client; redacts secrets & truncates large HTML automatically.
 * Best-effort (never crashes a committed action if the migration hasn't run yet).
 */
export async function recordAuditLog(params: RecordAuditParams): Promise<void> {
  try {
    const admin = createAdminClient();
    const meta =
      params.ipAddress !== undefined || params.userAgent !== undefined
        ? { ipAddress: params.ipAddress ?? null, userAgent: params.userAgent ?? null }
        : await extractRequestMetaFromHeaders();

    const safeChanges = params.changes
      ? redactSensitiveFields(params.changes)
      : {};

    await admin.from("audit_logs").insert({
      actor_type: params.actorType,
      actor_id: params.actorId ?? null,
      actor_email: params.actorEmail ? params.actorEmail.trim().slice(0, 200) : null,
      actor_name: params.actorName ? params.actorName.trim().slice(0, 160) : null,
      api_key_id: params.apiKeyId ?? null,
      api_key_name: params.apiKeyName ? params.apiKeyName.trim().slice(0, 120) : null,
      action: params.action,
      resource_type: params.resourceType,
      resource_id: params.resourceId ? String(params.resourceId).slice(0, 120) : null,
      resource_title: params.resourceTitle
        ? String(params.resourceTitle).trim().slice(0, 240)
        : null,
      changes: safeChanges as Json,
      ip_address: meta.ipAddress,
      user_agent: meta.userAgent,
    });
  } catch {
    // Best-effort: never break a successful mutation if audit table isn't migrated yet.
  }
}

export async function recordUserAuditLog(params: {
  userId: string;
  userEmail?: string | null;
  userName?: string | null;
  role?: string | null;
  action: AuditAction;
  resourceType: AuditResourceType;
  resourceId?: string | null;
  resourceTitle?: string | null;
  changes?: Record<string, unknown>;
  request?: NextRequest | Request;
}): Promise<void> {
  const actorType: AuditActorType =
    params.role === "admin"
      ? "admin"
      : params.role === "moderator"
        ? "moderator"
        : params.role === "top_contributor" || params.role === "contributor"
          ? "contributor"
          : "student";

  const meta = params.request
    ? extractRequestMetaFromRequest(params.request)
    : undefined;

  await recordAuditLog({
    actorType,
    actorId: params.userId,
    actorEmail: params.userEmail ?? null,
    actorName: params.userName ?? null,
    action: params.action,
    resourceType: params.resourceType,
    resourceId: params.resourceId ?? null,
    resourceTitle: params.resourceTitle ?? null,
    changes: params.changes,
    ipAddress: meta?.ipAddress,
    userAgent: meta?.userAgent,
  });
}

export async function recordApiAuditLog(params: {
  key: AuthenticatedApiKey;
  action: AuditAction;
  resourceType: AuditResourceType;
  resourceId?: string | null;
  resourceTitle?: string | null;
  changes?: Record<string, unknown>;
  request?: NextRequest | Request;
}): Promise<void> {
  const meta = params.request
    ? extractRequestMetaFromRequest(params.request)
    : undefined;

  await recordAuditLog({
    actorType: "api_key",
    actorId: null,
    actorEmail: null,
    actorName: params.key.name,
    apiKeyId: params.key.id,
    apiKeyName: params.key.name,
    action: params.action,
    resourceType: params.resourceType,
    resourceId: params.resourceId ?? null,
    resourceTitle: params.resourceTitle ?? null,
    changes: params.changes,
    ipAddress: meta?.ipAddress,
    userAgent: meta?.userAgent,
  });
}
