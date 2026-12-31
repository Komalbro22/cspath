"use client";

import { Printer } from "lucide-react";

export function PrintNoteButton({
  label = "Print / Save as PDF",
}: {
  label?: string;
}) {
  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="no-print flex flex-col items-start gap-1 sm:items-end">
      <button
        type="button"
        onClick={handlePrint}
        title="Opens your browser print dialog — no sign-in needed"
        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-border-strong bg-surface px-3.5 text-xs font-semibold text-ink transition-colors hover:bg-surface-muted cursor-pointer"
      >
        <Printer className="h-3.5 w-3.5" aria-hidden="true" />
        {label}
      </button>
      <span className="text-[11px] text-ink-muted">
        No sign-in needed · opens A4 print view
      </span>
    </div>
  );
}
