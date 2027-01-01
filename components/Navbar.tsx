"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { BrandMark } from "./BrandMark";
import { ThemeToggle } from "./ThemeToggle";
import { getTodayISTDateKey } from "@/lib/progress";
import { createClient } from "@/lib/supabase/client";
import { hasSupabaseEnv } from "@/lib/supabase/config";

export function Navbar() {
  const pathname = usePathname();
  const [openPath, setOpenPath] = useState<string | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [dueRevisionCount, setDueRevisionCount] = useState(0);

  const open = openPath === pathname;

  useEffect(() => {
    if (!hasSupabaseEnv()) return;
    let active = true;
    const supabase = createClient();

    const fetchDueCount = async (userId: string) => {
      try {
        const todayIST = getTodayISTDateKey();
        const { count, error } = await supabase
          .from("chapter_progress")
          .select("id", { count: "exact", head: true })
          .eq("user_id", userId)
          .in("status", ["done", "revised_once", "revised_twice", "revised_thrice"])
          .lte("next_revision_due_at", todayIST);

        if (!active) return;
        setDueRevisionCount(!error && typeof count === "number" ? count : 0);
      } catch {
        if (active) setDueRevisionCount(0);
      }
    };

    const syncAuth = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!active) return;
      setSignedIn(Boolean(user));
      if (user) {
        await fetchDueCount(user.id);
      } else {
        setDueRevisionCount(0);
      }
    };

    syncAuth();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setSignedIn(Boolean(session?.user));
      if (session?.user) {
        fetchDueCount(session.user.id);
      } else {
        setDueRevisionCount(0);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [pathname]);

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
    { href: "/notes", label: "Notes" },
    { href: "/questions", label: "Questions" },
    { href: "/#planner", label: "Calculator" },
  ];

  const isActive = (href: string) =>
    href === "/" || href.startsWith("/#")
      ? false
      : pathname === href || pathname.startsWith(`${href}/`);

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
            href={signedIn ? "/dashboard" : "/login"}
            aria-label={
              signedIn && dueRevisionCount > 0
                ? `Dashboard — ${dueRevisionCount} ${dueRevisionCount === 1 ? "revision" : "revisions"} due`
                : undefined
            }
            className="ml-1 inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-hover"
          >
            <span>{signedIn ? "Dashboard" : "Sign in"}</span>
            {signedIn && dueRevisionCount > 0 && (
              <span
                className="inline-flex min-w-5 h-5 items-center justify-center rounded-full bg-accent px-1.5 text-[11px] font-bold leading-none text-ink tabular-nums"
                title={`${dueRevisionCount} revision${dueRevisionCount === 1 ? "" : "s"} due today or overdue`}
              >
                {dueRevisionCount > 99 ? "99+" : dueRevisionCount}
              </span>
            )}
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
              href={signedIn ? "/dashboard" : "/login"}
              className="mt-2 inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-base font-semibold text-white transition-colors hover:bg-primary-hover"
            >
              <span>{signedIn ? "Dashboard" : "Sign in"}</span>
              {signedIn && dueRevisionCount > 0 && (
                <span className="inline-flex min-w-5 h-5 items-center justify-center rounded-full bg-accent px-1.5 text-[11px] font-bold leading-none text-ink tabular-nums">
                  {dueRevisionCount > 99 ? "99+" : dueRevisionCount}
                </span>
              )}
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
}
