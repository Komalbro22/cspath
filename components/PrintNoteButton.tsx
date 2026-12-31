"use client";

import { Printer } from "lucide-react";

export function PrintNoteButton({ label = "Download / Print" }: { label?: string }) {
  const handlePrint = () => {
    window.print();
  };

  return (
    <button
      type="button"
      onClick={handlePrint}
      className="no-print inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-border-strong bg-surface px-3.5 text-xs font-semibold text-ink transition-colors hover:bg-surface-muted cursor-pointer"
    >
      <Printer className="h-3.5 w-3.5" aria-hidden="true" />
      {label}
    </button>
  );
}
