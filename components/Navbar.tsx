"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { BrandMark } from "./BrandMark";
import { ThemeToggle } from "./ThemeToggle";
import { createClient } from "@/lib/supabase/client";
import { hasSupabaseEnv } from "@/lib/supabase/config";

interface NavAuthState {
  signedIn: boolean;
  isAdmin: boolean;
}

export function Navbar() {
  const pathname = usePathname();
  const [openPath, setOpenPath] = useState<string | null>(null);
  const [auth, setAuth] = useState<NavAuthState>({
    signedIn: false,
    isAdmin: false,
  });

  const open = openPath === pathname;

  useEffect(() => {
    if (!hasSupabaseEnv()) return;
    let active = true;
    const supabase = createClient();

    const syncAuth = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!active) return;
      if (!user) {
        setAuth({ signedIn: false, isAdmin: false });
        return;
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .maybeSingle();

      if (!active) return;
      setAuth({ signedIn: true, isAdmin: profile?.role === "admin" });
    };

    syncAuth();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => {
      syncAuth();
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenPath(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  // Hide the public marketing navbar inside the dedicated /admin workspace.
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    return null;
  }

  const navLinks = [
    { href: "/courses", label: "Courses" },
    { href: "/about", label: "About" },
    ...(auth.signedIn
      ? [
          ...(auth.isAdmin ? [{ href: "/admin", label: "Admin" }] : []),
          { href: "/dashboard", label: "Dashboard" },
        ]
      : [{ href: "/login", label: "Sign in" }]),
  ];

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <header
      className="sticky top-0 z-50 border-b border-border"
      style={{ backgroundColor: "var(--nav-bg)" }}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link
          href="/"
          className="inline-flex items-center gap-2.5 text-ink font-display text-lg font-bold tracking-tight"
        >
          <BrandMark className="h-7 w-7 shrink-0" />
          <span>CS Path</span>
        </Link>

        {/* Desktop navigation */}
        <nav aria-label="Primary" className="hidden md:flex items-center gap-2">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={isActive(link.href) ? "page" : undefined}
              className={`rounded-xl px-3.5 py-2 text-sm font-medium transition-colors ${
                isActive(link.href)
                  ? "bg-primary-soft text-primary-text"
                  : "text-ink-muted hover:text-ink hover:bg-surface-muted"
              }`}
            >
              {link.label}
            </Link>
          ))}
          <div className="mx-1.5 h-5 w-px bg-border" aria-hidden="true" />
          <ThemeToggle />
          <Link
            href={auth.signedIn ? "/dashboard" : "/#calculator"}
            className="ml-1 inline-flex h-10 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-hover"
          >
            {auth.signedIn ? "Open dashboard" : "Try the calculator"}
          </Link>
        </nav>

        {/* Mobile controls */}
        <div className="flex md:hidden items-center gap-2">
          <ThemeToggle />
          <button
            type="button"
            onClick={() =>
              setOpenPath((prev) => (prev === pathname ? null : pathname))
            }
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? "Close navigation menu" : "Open navigation menu"}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-surface text-ink transition-colors hover:bg-surface-muted cursor-pointer"
          >
            {open ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile menu drawer */}
      {open && (
        <nav
          id="mobile-nav"
          aria-label="Mobile navigation"
          className="md:hidden border-t border-border bg-surface px-4 py-4"
        >
          <div className="flex flex-col gap-1.5">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                aria-current={isActive(link.href) ? "page" : undefined}
                className={`rounded-xl px-4 py-3 text-base font-medium transition-colors ${
                  isActive(link.href)
                    ? "bg-primary-soft text-primary-text"
                    : "text-ink hover:bg-surface-muted"
                }`}
              >
                {link.label}
              </Link>
            ))}
            <Link
              href={auth.signedIn ? "/dashboard" : "/#calculator"}
              className="mt-2 inline-flex h-11 items-center justify-center rounded-xl bg-primary px-4 text-base font-semibold text-white transition-colors hover:bg-primary-hover"
            >
              {auth.signedIn ? "Open dashboard" : "Try the calculator"}
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
}
