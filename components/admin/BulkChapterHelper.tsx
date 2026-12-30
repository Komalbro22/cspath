"use client";

import { useState } from "react";
import { Search } from "lucide-react";

export function BulkChapterHelper({
  placeholder,
}: {
  placeholder: string;
}) {
  const [text, setText] = useState("");
  const count = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean).length;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs text-ink-muted">
        <label htmlFor="bulk-titles" className="font-semibold">
          Chapter titles (one per line)
        </label>
        <span className="tabular-nums font-semibold text-primary-text">
          {count} {count === 1 ? "line" : "lines"} detected
        </span>
      </div>
      <textarea
        id="bulk-titles"
        name="titles"
        rows={6}
        required
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-xl border border-border-strong bg-bg px-3 py-2.5 text-sm text-ink"
      />
    </div>
  );
}

export function AdminSearchInput({
  value,
  onChange,
  placeholder = "Search...",
}: {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="relative w-full sm:max-w-xs">
      <Search
        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
        aria-hidden="true"
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="h-10 w-full rounded-xl border border-border-strong bg-surface pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted/70"
      />
    </div>
  );
}
