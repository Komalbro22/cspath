import { NextResponse, type NextRequest } from "next/server";
import { authenticateApiRequest } from "@/lib/api/auth";
import { apiError, logApiAudit, parseJsonBody, revalidateContentCaches } from "@/lib/api/helpers";
import { isAdminAssignableRole } from "@/lib/contributions";
import { isUuid } from "@/lib/validation";

/**
 * PATCH /api/v1/users/:id/role
 * Grants or revokes student / contributor / top_contributor / moderator.
 * NEVER grants or modifies `admin` (SQL-only safety rule).
 * Scope: `roles:write` (or `admin:*`).
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!isUuid(id)) {
    return apiError(422, "validation_error", "Invalid user UUID.", {
      id: "Must be a valid UUID.",
    });
  }

  const auth = await authenticateApiRequest(request, "roles:write");
  if (!auth.ok) return auth.response;

  const parsed = await parseJsonBody(request);
  if (!parsed.ok) return parsed.response;

  const newRole = typeof parsed.body.role === "string" ? parsed.body.role.trim() : "";
  const reason =
    typeof parsed.body.reason === "string" ? parsed.body.reason.trim().slice(0, 300) : "";

  if (!isAdminAssignableRole(newRole)) {
    return apiError(422, "validation_error", "Validation failed.", {
      role: 'Allowed roles: "student", "contributor", "top_contributor", "moderator". "admin" is SQL-only.',
    });
  }

  const { data: existing, error: fetchErr } = await auth.admin
    .from("profiles")
    .select("id, full_name, role")
    .eq("id", id)
    .maybeSingle();

  if (fetchErr) return apiError(500, "db_error", fetchErr.message);
  if (!existing) return apiError(404, "not_found", "User profile not found.");
  if (existing.role === "admin") {
    return apiError(
      403,
      "admin_role_locked",
      "Admin accounts cannot be modified via API."
    );
  }

  const { data: updated, error: updErr } = await auth.admin
    .from("profiles")
    .update({
      role: newRole,
      early_access: newRole === "top_contributor" || newRole === "moderator",
    })
    .eq("id", id)
    .select("id, full_name, role, early_access, updated_at")
    .single();

  if (updErr) return apiError(500, "db_error", updErr.message);

  revalidateContentCaches();
  await logApiAudit(
    auth.admin,
    auth.key,
    "api.users.set_role",
    "user",
    id,
    `Changed role for ${existing.full_name || id} from ${existing.role} to ${newRole}`,
    { old_role: existing.role, new_role: newRole, reason: reason || null },
    { request, auditAction: "role_change", resourceTitle: existing.full_name || id }
  );

  return NextResponse.json({ ok: true, user: updated });
}
