import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/adminServer";
import {
  extractBearerToken,
  hasScope,
  sha256Hex,
  type ApiScope,
} from "./scopes";

export interface AuthenticatedApiKey {
  id: string;
  name: string;
  keyPrefix: string;
  scopes: string[];
  createdBy: string | null;
}

export type ApiAuthResult =
  | { ok: true; key: AuthenticatedApiKey; admin: ReturnType<typeof createAdminClient> }
  | { ok: false; response: NextResponse };

export async function authenticateApiRequest(
  request: NextRequest,
  requiredScope: ApiScope
): Promise<ApiAuthResult> {
  const token = extractBearerToken(request.headers.get("authorization"));
  if (!token) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: {
            code: "unauthorized",
            message: "Missing or malformed Authorization: Bearer csp_live_... header.",
          },
        },
        { status: 401 }
      ),
    };
  }

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch (err) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: {
            code: "server_not_configured",
            message:
              err instanceof Error
                ? err.message
                : "API authentication is not configured on the server.",
          },
        },
        { status: 500 }
      ),
    };
  }

  const keyHash = sha256Hex(token);
  const { data: keyRow, error } = await admin
    .from("api_keys")
    .select("id, name, key_prefix, scopes, revoked_at, created_by, last_used_at")
    .eq("key_hash", keyHash)
    .maybeSingle();

  if (error) {
    if (error.code === "42P01" || error.message.includes("api_keys")) {
      return {
        ok: false,
        response: NextResponse.json(
          {
            error: {
              code: "migration_pending",
              message: "Run supabase/migrations/20270101000500_content_api.sql first.",
            },
          },
          { status: 503 }
        ),
      };
    }
    return {
      ok: false,
      response: NextResponse.json(
        { error: { code: "auth_lookup_failed", message: "Could not verify API key." } },
        { status: 500 }
      ),
    };
  }

  if (!keyRow || keyRow.revoked_at) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: {
            code: "invalid_api_key",
            message: "API key is invalid or has been revoked.",
          },
        },
        { status: 401 }
      ),
    };
  }

  if (!hasScope(keyRow.scopes ?? [], requiredScope)) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: {
            code: "insufficient_scope",
            message: `This API key lacks required scope: ${requiredScope}.`,
          },
        },
        { status: 403 }
      ),
    };
  }

  // Best-effort throttled last_used_at ping (at most once per 60s per key).
  const nowMs = Date.now();
  const prevMs = keyRow.last_used_at ? new Date(keyRow.last_used_at).getTime() : 0;
  if (nowMs - prevMs > 60_000) {
    void admin
      .from("api_keys")
      .update({ last_used_at: new Date(nowMs).toISOString() })
      .eq("id", keyRow.id)
      .then(() => undefined, () => undefined);
  }

  return {
    ok: true,
    admin,
    key: {
      id: keyRow.id,
      name: keyRow.name,
      keyPrefix: keyRow.key_prefix,
      scopes: keyRow.scopes ?? [],
      createdBy: keyRow.created_by,
    },
  };
}
