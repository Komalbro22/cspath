"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, CalendarDays, LayoutDashboard, LogOut } from "lucide-react";

const LINKS = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/admin/courses", label: "Courses", icon: BookOpen, exact: false },
  { href: "/admin/attempts", label: "Attempts", icon: CalendarDays, exact: false },
];

export function AdminSidebar() {
  const pathname = usePathname();

  const isActive = (href: string, exact: boolean) =>
    exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <aside className="w-full shrink-0 border-b border-border bg-surface lg:w-56 lg:border-b-0 lg:border-r">
      <div className="flex flex-row items-center justify-between gap-2 overflow-x-auto px-4 py-3 lg:flex-col lg:items-stretch lg:gap-6 lg:p-5">
        <div className="flex flex-row items-center gap-1.5 lg:flex-col lg:items-stretch lg:gap-1">
          <p className="hidden lg:block px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            Admin Panel
          </p>
          {LINKS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href, item.exact);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`inline-flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold transition-colors ${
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
        </div>

        <div className="flex shrink-0 items-center gap-2 lg:flex-col lg:items-stretch lg:border-t lg:border-border lg:pt-4">
          <Link
            href="/dashboard"
            className="inline-flex h-9 items-center justify-center rounded-xl border border-border bg-bg px-3 text-xs font-semibold text-ink hover:bg-surface-muted"
          >
            Dashboard
          </Link>
          <form action="/auth/signout" method="post" className="lg:w-full">
            <button
              type="submit"
              className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-border bg-surface-muted px-3 text-xs font-semibold text-ink hover:bg-border cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </form>
        </div>
      </div>
    </aside>
  );
}
