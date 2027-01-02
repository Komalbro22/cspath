"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "./server";
import { recordUserAuditLog } from "./audit";
import { generateApiKey, normalizeScopes } from "@/lib/api/scopes";
import { isUuid } from "@/lib/validation";

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Authentication required.");

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role, is_blocked, full_name")
    .eq("id", user.id)
    .maybeSingle();

  if (error || !profile || profile.role !== "admin" || profile.is_blocked) {
    throw new Error("Admin access required.");
  }

  return {
    supabase,
    user,
    adminName: profile.full_name || user.email || "Admin",
    adminLabel: profile.full_name || user.email || "Admin",
  };
}

export async function createApiKeyAction(input: {
  name: string;
  scopes: string[];
}): Promise<{
  ok?: boolean;
  error?: string;
  rawKey?: string;
  keyPrefix?: string;
}> {
  try {
    const { supabase, user, adminName, adminLabel } = await requireAdmin();
    const name = input.name.trim();
    if (name.length < 2 || name.length > 80) {
      return { error: "Key name must be between 2 and 80 characters." };
    }

    const scopes = normalizeScopes(input.scopes);
    if (scopes.length === 0) {
      return { error: "Select at least one scope." };
    }

    const { rawKey, keyPrefix, keyHash } = generateApiKey();

    const { data, error } = await supabase
      .from("api_keys")
      .insert({
        name,
        key_prefix: keyPrefix,
        key_hash: keyHash,
        scopes,
        created_by: user.id,
      })
      .select("id")
      .single();

    if (error) {
      if (error.code === "42P01" || error.message.includes("api_keys")) {
        return { error: "Run supabase/migrations/20270101000500_content_api.sql first." };
      }
      return { error: error.message };
    }

    await supabase.from("admin_logs").insert({
      admin_id: user.id,
      admin_label: adminLabel,
      action: "api_key.create",
      target_type: "api_key",
      target_id: data.id,
      summary: `Created API key "${name}" (${keyPrefix}) with ${scopes.length} scope(s)`,
      metadata: { scopes },
    });

    await recordUserAuditLog({
      userId: user.id,
      userEmail: user.email,
      userName: adminName,
      role: "admin",
      action: "create",
      resourceType: "api_key",
      resourceId: data.id,
      resourceTitle: name,
      changes: { name, key_prefix: keyPrefix, scopes },
    });

    revalidatePath("/admin/api-keys");
    revalidatePath("/admin/audit");
    return { ok: true, rawKey, keyPrefix };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not create API key." };
  }
}

export async function revokeApiKeyAction(
  id: string,
  name: string
): Promise<{ ok?: boolean; error?: string; message?: string }> {
  try {
    const { supabase, user, adminName, adminLabel } = await requireAdmin();
    if (!isUuid(id)) return { error: "Invalid API key ID." };

    const { error } = await supabase
      .from("api_keys")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", id);

    if (error) return { error: error.message };

    await supabase.from("admin_logs").insert({
      admin_id: user.id,
      admin_label: adminLabel,
      action: "api_key.revoke",
      target_type: "api_key",
      target_id: id,
      summary: `Revoked API key "${name}"`,
      metadata: {},
    });

    await recordUserAuditLog({
      userId: user.id,
      userEmail: user.email,
      userName: adminName,
      role: "admin",
      action: "delete",
      resourceType: "api_key",
      resourceId: id,
      resourceTitle: name,
      changes: { status: { old: "active", new: "revoked" } },
    });

    revalidatePath("/admin/api-keys");
    revalidatePath("/admin/audit");
    return { ok: true, message: "API key revoked." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not revoke API key." };
  }
}
