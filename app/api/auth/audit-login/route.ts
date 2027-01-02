import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { recordUserAuditLog } from "@/lib/supabase/audit";

/**
 * POST /api/auth/audit-login
 * Records an append-only audit log entry when an admin or moderator completes login.
 * Strictly requires a verified Supabase session and same-origin request.
 */
export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  const expectedOrigin = request.nextUrl.origin;
  if (origin && origin !== expectedOrigin) {
    return NextResponse.json({ ok: false }, { status: 403 });
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ ok: false }, { status: 401 });
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role, full_name, is_blocked")
      .eq("id", user.id)
      .maybeSingle();

    if (
      !profile ||
      profile.is_blocked ||
      (profile.role !== "admin" && profile.role !== "moderator")
    ) {
      return NextResponse.json({ ok: true, recorded: false });
    }

    await recordUserAuditLog({
      userId: user.id,
      userEmail: user.email,
      userName: profile.full_name || user.email,
      role: profile.role,
      action: "login",
      resourceType: "user",
      resourceId: user.id,
      resourceTitle: user.email || profile.full_name || "Admin login",
      changes: { method: "password" },
      request,
    });

    return NextResponse.json({ ok: true, recorded: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
