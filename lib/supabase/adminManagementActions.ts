"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "./server";
import { recordUserAuditLog } from "./audit";
import { isUuid } from "@/lib/validation";
import { isAdminAssignableRole } from "@/lib/contributions";
import type { ActionResult } from "./adminActions";

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Authentication required. Please sign in again.");
  }

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role, is_blocked, full_name")
    .eq("id", user.id)
    .maybeSingle();

  if (error || !profile || profile.role !== "admin" || profile.is_blocked) {
    throw new Error("Admin access required.");
  }

  return { supabase, user, actorName: profile.full_name || user.email || "Admin" };
}

export async function setUserBlockedAction(
  userId: string,
  blocked: boolean,
  reason = ""
): Promise<ActionResult> {
  try {
    const { supabase, user, actorName } = await requireAdmin();
    if (!isUuid(userId)) {
      return { error: "Invalid user ID." };
    }

    const { data: target } = await supabase
      .from("profiles")
      .select("full_name, is_blocked")
      .eq("id", userId)
      .maybeSingle();

    const { error } = await supabase.rpc("admin_set_user_blocked", {
      p_user_id: userId,
      p_blocked: blocked,
      p_reason: reason.trim().slice(0, 300),
    });

    if (error) {
      return { error: error.message };
    }

    await recordUserAuditLog({
      userId: user.id,
      userEmail: user.email,
      userName: actorName,
      role: "admin",
      action: "update",
      resourceType: "user",
      resourceId: userId,
      resourceTitle: target?.full_name || userId,
      changes: {
        is_blocked: { old: Boolean(target?.is_blocked), new: blocked },
        ...(reason.trim() ? { reason: reason.trim().slice(0, 300) } : {}),
      },
    });

    revalidatePath("/admin");
    revalidatePath("/admin/users");
    revalidatePath(`/admin/users/${userId}`);
    revalidatePath("/admin/logs");
    revalidatePath("/admin/audit");
    return {
      ok: true,
      message: blocked ? "Student account blocked." : "Student account unblocked.",
    };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Could not update account status.",
    };
  }
}

export async function setUserRoleAction(
  userId: string,
  newRole: string,
  reason = ""
): Promise<ActionResult> {
  try {
    const { supabase, user, actorName } = await requireAdmin();
    if (!isUuid(userId)) {
      return { error: "Invalid user ID." };
    }
    if (!isAdminAssignableRole(newRole)) {
      return {
        error:
          "Allowed roles: student, contributor, top_contributor, moderator. Admin role is SQL-only.",
      };
    }

    const { data: target } = await supabase
      .from("profiles")
      .select("full_name, role")
      .eq("id", userId)
      .maybeSingle();

    const { error } = await supabase.rpc("admin_set_user_role", {
      p_user_id: userId,
      p_new_role: newRole,
      p_reason: reason.trim().slice(0, 300),
    });

    if (error) {
      return { error: error.message };
    }

    await recordUserAuditLog({
      userId: user.id,
      userEmail: user.email,
      userName: actorName,
      role: "admin",
      action: "role_change",
      resourceType: "user",
      resourceId: userId,
      resourceTitle: target?.full_name || userId,
      changes: {
        role: { old: target?.role ?? null, new: newRole },
        ...(reason.trim() ? { reason: reason.trim().slice(0, 300) } : {}),
      },
    });

    revalidatePath("/admin");
    revalidatePath("/admin/users");
    revalidatePath(`/admin/users/${userId}`);
    revalidatePath("/admin/logs");
    revalidatePath("/admin/audit");
    revalidatePath("/contributors");
    return {
      ok: true,
      message: `Role updated to ${newRole.replace("_", " ")}.`,
    };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Could not update user role.",
    };
  }
}
