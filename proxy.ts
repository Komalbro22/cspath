import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { hasSupabaseEnv, getSupabaseEnv } from "@/lib/supabase/config";

const PROTECTED_PREFIXES = ["/dashboard", "/onboarding", "/settings", "/contribute", "/admin"];

function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

/**
 * Next.js 16 request proxy:
 * - Refreshes the Supabase auth session cookie on every matching request.
 * - Redirects unauthenticated visitors away from /dashboard, /onboarding, and /admin.
 * - Note: role authorization is enforced BOTH here (for /admin) AND inside every
 *   Server Component and Server Action, plus Postgres RLS.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  if (!hasSupabaseEnv()) {
    return response;
  }

  const { url, key } = getSupabaseEnv();

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  // Always verify via Auth server (getUser), never trust getSession() alone.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname, search } = request.nextUrl;

  if (isProtectedPath(pathname) && !user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(loginUrl);
  }

  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    if (user) {
      const { data: profile, error: profErr } = await supabase
        .from("profiles")
        .select("role, is_blocked")
        .eq("id", user.id)
        .maybeSingle();

      // Fall back to role-only check if Part 1 migration hasn't been applied yet.
      let allowed = Boolean(
        profile && profile.role === "admin" && !profile.is_blocked
      );
      if (profErr) {
        const { data: fallback } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", user.id)
          .maybeSingle();
        allowed = Boolean(fallback && fallback.role === "admin");
      }

      if (!allowed) {
        const dashUrl = request.nextUrl.clone();
        dashUrl.pathname = "/dashboard";
        dashUrl.search = "?denied=admin";
        return NextResponse.redirect(dashUrl);
      }
    }
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon.svg|opengraph-image|sitemap.xml|robots.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
