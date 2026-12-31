"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, BookOpen, FileText, Search, X } from "lucide-react";

export interface SearchableStudyItem {
  type: "paper" | "chapter";
  title: string;
  subtitle: string;
  course: string;
  href: string;
  keywords: string;
}

export function HomeSearch({ items }: { items: SearchableStudyItem[] }) {
  const [query, setQuery] = useState("");

  const trimmed = query.trim().toLowerCase();

  const matches = useMemo(() => {
    if (!trimmed) return [];
    const tokens = trimmed.split(/\s+/).filter(Boolean);
    return items
      .filter((item) => {
        const hay = `${item.title} ${item.subtitle} ${item.course} ${item.keywords}`.toLowerCase();
        return tokens.every((t) => hay.includes(t));
      })
      .slice(0, 8);
  }, [items, trimmed]);

  return (
    <div className="relative mx-auto w-full max-w-2xl">
      <label htmlFor="home-study-search" className="sr-only">
        Search published papers and chapters
      </label>
      <div className="relative flex items-center">
        <Search
          className="pointer-events-none absolute left-4 h-5 w-5 text-ink-muted"
          aria-hidden="true"
        />
        <input
          id="home-study-search"
          type="text"
          role="searchbox"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search papers or chapters (e.g. Company Law, GST, Drafting)..."
          autoComplete="off"
          className="h-14 w-full rounded-2xl border border-border-strong bg-surface pl-12 pr-11 text-base text-ink shadow-sm placeholder:text-ink-muted focus:border-primary focus:outline-none focus-visible:outline-none focus:ring-2 focus:ring-primary/20"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label="Clear search"
            className="absolute right-3 inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-muted hover:text-ink cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {trimmed.length > 0 && (
        <div
          role="region"
          aria-label="Search results"
          className="relative z-30 mt-2 overflow-hidden rounded-2xl border border-border bg-surface text-left shadow-lg"
        >
          {matches.length === 0 ? (
            <p className="px-5 py-4 text-sm text-ink-muted">
              No published papers or chapters matched &ldquo;{query.trim()}&rdquo;.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {matches.map((item) => (
                <li key={`${item.type}-${item.href}`}>
                  <Link
                    href={item.href}
                    className="flex items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-surface-muted"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span
                        className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                          item.type === "paper"
                            ? "bg-primary-soft text-primary-text"
                            : "bg-accent-soft text-accent-text"
                        }`}
                      >
                        {item.type === "paper" ? (
                          <BookOpen className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <FileText className="h-4 w-4" aria-hidden="true" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ink truncate">
                          {item.title}
                        </p>
                        <p className="text-xs text-ink-muted truncate">
                          {item.course} · {item.subtitle}
                        </p>
                      </div>
                    </div>
                    <ArrowRight
                      className="h-4 w-4 shrink-0 text-ink-muted"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
