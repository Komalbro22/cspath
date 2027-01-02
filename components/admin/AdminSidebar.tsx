"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  FileClock,
  Flag,
  History,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Newspaper,
  Users,
} from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import { ThemeToggle } from "@/components/ThemeToggle";

const LINKS = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, exact: true, modAllowed: false },
  { href: "/admin/submissions", label: "Submissions", icon: FileClock, exact: false, modAllowed: true },
  { href: "/admin/reports", label: "Reports", icon: Flag, exact: false, modAllowed: true },
  { href: "/admin/users", label: "Users", icon: Users, exact: false, modAllowed: false },
  { href: "/admin/analytics", label: "Analytics", icon: BarChart3, exact: false, modAllowed: false },
  { href: "/admin/audit", label: "Audit Trail", icon: History, exact: false, modAllowed: false },
  { href: "/admin/logs", label: "Admin Log", icon: History, exact: false, modAllowed: false },
  { href: "/admin/api-keys", label: "API Keys", icon: KeyRound, exact: false, modAllowed: false },
  { href: "/admin/courses", label: "Courses", icon: BookOpen, exact: false, modAllowed: false },
  { href: "/admin/updates", label: "Updates", icon: Newspaper, exact: false, modAllowed: false },
  { href: "/admin/attempts", label: "Attempts", icon: CalendarDays, exact: false, modAllowed: false },
];

export function AdminSidebar({ role = "admin" }: { role?: "admin" | "moderator" }) {
  const pathname = usePathname();
  const visibleLinks = role === "moderator" ? LINKS.filter((l) => l.modAllowed) : LINKS;

  const isActive = (href: string, exact: boolean) =>
    exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <aside className="w-full shrink-0 border-b border-border bg-surface lg:sticky lg:top-0 lg:h-screen lg:w-60 lg:border-b-0 lg:border-r">
      <div className="flex flex-col gap-3 px-4 py-3 lg:h-full lg:gap-6 lg:p-5">
        {/* Brand row + theme toggle */}
        <div className="flex items-center justify-between gap-2">
          <Link
            href={role === "moderator" ? "/admin/submissions" : "/admin"}
            className="inline-flex items-center gap-2 font-display text-base font-bold tracking-tight text-ink"
          >
            <BrandMark className="h-7 w-7 shrink-0" />
            <span>CS Path</span>
            <span className="rounded-md bg-primary-soft px-1.5 py-0.5 font-sans text-[10px] font-bold uppercase tracking-wider text-primary-text">
              {role === "moderator" ? "Mod" : "Admin"}
            </span>
          </Link>
          <ThemeToggle />
        </div>

        {/* Navigation links */}
        <nav
          aria-label="Admin navigation"
          className="flex flex-row items-center gap-1.5 overflow-x-auto lg:flex-col lg:items-stretch lg:gap-1"
        >
          {visibleLinks.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href, item.exact);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-colors sm:px-3 sm:py-2 sm:text-sm ${
                  active
                    ? "bg-primary-soft text-primary-text"
                    : "text-ink-muted hover:bg-surface-muted hover:text-ink"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Footer actions */}
        <div className="flex items-center gap-2 lg:mt-auto lg:flex-col lg:items-stretch lg:border-t lg:border-border lg:pt-4">
          <Link
            href="/dashboard"
            className="inline-flex h-9 items-center justify-center rounded-xl border border-border bg-bg px-3 text-xs font-semibold text-ink hover:bg-surface-muted"
          >
            Student dashboard
          </Link>
          <Link
            href="/"
            className="inline-flex h-9 items-center justify-center rounded-xl border border-border bg-bg px-3 text-xs font-semibold text-ink hover:bg-surface-muted"
          >
            View public site
          </Link>
          <form action="/auth/signout" method="post" className="lg:w-full">
            <button
              type="submit"
              className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-border bg-surface-muted px-3 text-xs font-semibold text-ink hover:bg-border cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </form>
        </div>
      </div>
    </aside>
  );
}
