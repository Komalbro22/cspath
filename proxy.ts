import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { hasSupabaseEnv, getSupabaseEnv } from "@/lib/supabase/config";

const PROTECTED_PREFIXES = ["/dashboard", "/onboarding", "/settings", "/contribute", "/admin"];

function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function hasSupabaseAuthCookie(request: NextRequest): boolean {
  return request.cookies
    .getAll()
    .some((c) => /^sb-.+-auth-token/.test(c.name) && Boolean(c.value));
}

/**
 * Next.js 16 request proxy:
 * - On public routes with NO Supabase auth cookie, skips Auth server round-trips completely.
 * - On protected routes OR when an auth cookie exists, refreshes session & verifies via getUser().
 * - Redirects unauthenticated visitors away from /dashboard, /onboarding, /settings, /contribute, and /admin.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  if (!hasSupabaseEnv()) {
    return response;
  }

  const { pathname, search } = request.nextUrl;
  const protectedRoute = isProtectedPath(pathname);
  const hasAuthCookie = hasSupabaseAuthCookie(request);

  // Fast path: anonymous visitor on a public route — zero network calls!
  if (!protectedRoute && !hasAuthCookie) {
    return response;
  }

  // Protected route with no auth cookie — redirect straight to /login without waiting on Auth API.
  if (protectedRoute && !hasAuthCookie) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(loginUrl);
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

  if (protectedRoute && !user) {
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

      const isModAllowedPath =
        pathname === "/admin/submissions" ||
        pathname.startsWith("/admin/submissions/") ||
        pathname === "/admin/reports" ||
        pathname.startsWith("/admin/reports/");

      let allowed = Boolean(
        profile &&
          !profile.is_blocked &&
          (profile.role === "admin" ||
            (profile.role === "moderator" && isModAllowedPath))
      );
      if (profErr) {
        const { data: fallback } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", user.id)
          .maybeSingle();
        allowed = Boolean(
          fallback &&
            (fallback.role === "admin" ||
              (fallback.role === "moderator" && isModAllowedPath))
        );
      }

      if (!allowed) {
        const dashUrl = request.nextUrl.clone();
        dashUrl.pathname =
          profile?.role === "moderator" && !profile.is_blocked
            ? "/admin/submissions"
            : "/dashboard";
        dashUrl.search =
          profile?.role === "moderator" && !profile.is_blocked
            ? ""
            : "?denied=admin";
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
