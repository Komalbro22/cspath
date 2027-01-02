import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { recordUserAuditLog } from "@/lib/supabase/audit";
import { getSafeNextPath } from "@/lib/validation";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const requestedNext = searchParams.get("next");

  if (!code) {
    return NextResponse.redirect(`${origin}/login?error=missing_code`);
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return NextResponse.redirect(`${origin}/login?error=auth_failed`);
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.redirect(`${origin}/login?error=no_user`);
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, full_name, onboarding_completed")
    .eq("id", user.id)
    .maybeSingle();

  if (profile?.role === "admin" || profile?.role === "moderator") {
    await recordUserAuditLog({
      userId: user.id,
      userEmail: user.email,
      userName: profile.full_name || user.email,
      role: profile.role,
      action: "login",
      resourceType: "user",
      resourceId: user.id,
      resourceTitle: user.email || profile.full_name || "Admin login",
      changes: { method: "oauth_or_magic_link" },
      request,
    });
  }

  // Honour safe explicit next path if the user has permission for it.
  if (requestedNext) {
    const safeNext = getSafeNextPath(requestedNext, "/dashboard");
    if (safeNext.startsWith("/admin") && profile?.role !== "admin" && profile?.role !== "moderator") {
      return NextResponse.redirect(`${origin}/dashboard?denied=admin`);
    }
    return NextResponse.redirect(`${origin}${safeNext}`);
  }

  if (profile?.role === "admin") {
    return NextResponse.redirect(`${origin}/admin`);
  }

  if (profile?.role === "moderator") {
    return NextResponse.redirect(`${origin}/admin/submissions`);
  }

  if (!profile?.onboarding_completed) {
    return NextResponse.redirect(`${origin}/onboarding`);
  }

  return NextResponse.redirect(`${origin}/dashboard`);
}
