"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { BrandMark } from "./BrandMark";
import { siteConfig } from "@/lib/siteConfig";
import { createClient } from "@/lib/supabase/client";
import { hasSupabaseEnv } from "@/lib/supabase/config";

export function Footer() {
  const pathname = usePathname();
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    if (!hasSupabaseEnv()) return;
    let active = true;
    const supabase = createClient();

    const sync = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (active) setSignedIn(Boolean(user));
    };

    sync();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setSignedIn(Boolean(session?.user));
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  // Keep the /admin workspace clean without the public marketing footer.
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    return null;
  }

  return (
    <footer className="border-t border-border bg-surface">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 md:py-16">
        <div className="grid gap-10 md:grid-cols-12">
          <div className="md:col-span-6 space-y-4">
            <Link
              href="/"
              className="inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-ink"
            >
              <BrandMark className="h-7 w-7 shrink-0" />
              <span>{siteConfig.name}</span>
            </Link>
            <p className="max-w-md text-sm leading-relaxed text-ink-muted">
              Free CS notes, lectures, practice questions, and a calm study
              planner for Indian Company Secretary students across CSEET,
              Executive, and Professional.
            </p>
            <p className="inline-block rounded-xl border border-border bg-surface-muted px-3.5 py-2 text-xs font-medium text-ink">
              Independent student project. Not affiliated with ICSI.
            </p>
            <p className="text-xs text-ink-muted">
              Contact:{" "}
              <a
                href={`mailto:${siteConfig.contactEmail}`}
                className="font-medium text-primary-text hover:underline"
              >
                {siteConfig.contactEmail}
              </a>
            </p>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-muted font-sans">
              Explore
            </h2>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link
                  href="/courses"
                  className="text-ink hover:text-primary-text transition-colors"
                >
                  Courses
                </Link>
              </li>
              <li>
                <Link
                  href="/notes"
                  className="text-ink hover:text-primary-text transition-colors"
                >
                  Study notes
                </Link>
              </li>
              <li>
                <Link
                  href="/questions"
                  className="text-ink hover:text-primary-text transition-colors"
                >
                  Questions
                </Link>
              </li>
              <li>
                <Link
                  href="/updates"
                  className="text-ink hover:text-primary-text transition-colors"
                >
                  ICSI Updates
                </Link>
              </li>
              <li>
                <Link
                  href="/contributors"
                  className="text-ink hover:text-primary-text transition-colors"
                >
                  Top contributors
                </Link>
              </li>
              <li>
                <Link
                  href="/about"
                  className="text-ink hover:text-primary-text transition-colors"
                >
                  About
                </Link>
              </li>
              <li>
                <Link
                  href={signedIn ? "/dashboard" : "/login"}
                  className="text-ink hover:text-primary-text transition-colors"
                >
                  {signedIn ? "Dashboard" : "Sign in"}
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-muted font-sans">
              Policies
            </h2>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link
                  href="/privacy"
                  className="text-ink hover:text-primary-text transition-colors"
                >
                  Privacy policy
                </Link>
              </li>
              <li>
                <Link
                  href="/terms"
                  className="text-ink hover:text-primary-text transition-colors"
                >
                  Terms of use
                </Link>
              </li>
              <li>
                <Link
                  href="/copyright"
                  className="text-ink hover:text-primary-text transition-colors"
                >
                  Copyright &amp; takedown
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-2 border-t border-border pt-6 text-xs text-ink-muted sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} {siteConfig.name}.</p>
          <p>Always verify exam details on official ICSI channels.</p>
        </div>
      </div>
    </footer>
  );
}
