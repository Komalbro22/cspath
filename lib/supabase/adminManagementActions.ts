"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "./server";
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
    .select("role, is_blocked")
    .eq("id", user.id)
    .maybeSingle();

  if (error || !profile || profile.role !== "admin" || profile.is_blocked) {
    throw new Error("Admin access required.");
  }

  return { supabase, user };
}

export async function setUserBlockedAction(
  userId: string,
  blocked: boolean,
  reason = ""
): Promise<ActionResult> {
  try {
    const { supabase } = await requireAdmin();
    if (!isUuid(userId)) {
      return { error: "Invalid user ID." };
    }

    const { error } = await supabase.rpc("admin_set_user_blocked", {
      p_user_id: userId,
      p_blocked: blocked,
      p_reason: reason.trim().slice(0, 300),
    });

    if (error) {
      return { error: error.message };
    }

    revalidatePath("/admin");
    revalidatePath("/admin/users");
    revalidatePath(`/admin/users/${userId}`);
    revalidatePath("/admin/logs");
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
    const { supabase } = await requireAdmin();
    if (!isUuid(userId)) {
      return { error: "Invalid user ID." };
    }
    if (!isAdminAssignableRole(newRole)) {
      return {
        error:
          "Allowed roles: student, contributor, top_contributor, moderator. Admin role is SQL-only.",
      };
    }

    const { error } = await supabase.rpc("admin_set_user_role", {
      p_user_id: userId,
      p_new_role: newRole,
      p_reason: reason.trim().slice(0, 300),
    });

    if (error) {
      return { error: error.message };
    }

    revalidatePath("/admin");
    revalidatePath("/admin/users");
    revalidatePath(`/admin/users/${userId}`);
    revalidatePath("/admin/logs");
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
