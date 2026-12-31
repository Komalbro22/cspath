"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, Printer } from "lucide-react";
import type { ChapterQuestionRow } from "@/lib/supabase/types";

export function QuestionsListClient({
  questions,
}: {
  questions: ChapterQuestionRow[];
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [openMap, setOpenMap] = useState<Record<string, boolean>>({});
  const savedBeforePrint = useRef<Map<HTMLDetailsElement, boolean> | null>(null);

  useEffect(() => {
    const onBeforePrint = () => {
      const container = containerRef.current;
      if (!container) return;
      const detailsList = Array.from(
        container.querySelectorAll<HTMLDetailsElement>("details.cs-question-details")
      );
      const snapshot = new Map<HTMLDetailsElement, boolean>();
      for (const el of detailsList) {
        snapshot.set(el, el.open);
        el.open = true;
      }
      savedBeforePrint.current = snapshot;
    };

    const onAfterPrint = () => {
      const snapshot = savedBeforePrint.current;
      if (!snapshot) return;
      for (const [el, wasOpen] of snapshot.entries()) {
        el.open = wasOpen;
      }
      savedBeforePrint.current = null;
    };

    window.addEventListener("beforeprint", onBeforePrint);
    window.addEventListener("afterprint", onAfterPrint);
    return () => {
      window.removeEventListener("beforeprint", onBeforePrint);
      window.removeEventListener("afterprint", onAfterPrint);
    };
  }, []);

  const handlePrintAll = () => {
    // Also synchronously open all <details> before calling window.print()
    // so every browser captures all answers even if beforeprint fires late.
    const container = containerRef.current;
    if (container && !savedBeforePrint.current) {
      const detailsList = Array.from(
        container.querySelectorAll<HTMLDetailsElement>("details.cs-question-details")
      );
      const snapshot = new Map<HTMLDetailsElement, boolean>();
      for (const el of detailsList) {
        snapshot.set(el, el.open);
        el.open = true;
      }
      savedBeforePrint.current = snapshot;
    }
    window.print();
    // Fallback restore for browsers that don't reliably fire afterprint
    window.setTimeout(() => {
      const snapshot = savedBeforePrint.current;
      if (!snapshot) return;
      for (const [el, wasOpen] of snapshot.entries()) {
        el.open = wasOpen;
      }
      savedBeforePrint.current = null;
    }, 500);
  };

  return (
    <div ref={containerRef} className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs font-semibold text-ink-muted tabular-nums">
          {questions.length} {questions.length === 1 ? "question" : "questions"} ·
          Answers stay hidden until you click &ldquo;Show answer&rdquo; (all
          answers are included automatically when printing).
        </p>
        <button
          type="button"
          onClick={handlePrintAll}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-border-strong bg-surface px-3.5 text-xs font-semibold text-ink transition-colors hover:bg-surface-muted cursor-pointer"
        >
          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
          Download / Print
        </button>
      </div>

      <ol className="space-y-5">
        {questions.map((q, idx) => {
          const isOpen = Boolean(openMap[q.id]);
          return (
            <li
              key={q.id}
              className="print-card overflow-hidden rounded-3xl border border-border bg-surface p-5 sm:p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-lg bg-primary-soft px-2 text-xs font-bold text-primary-text tabular-nums">
                    Q{idx + 1}
                  </span>
                  {q.source && (
                    <span className="rounded-full border border-border bg-bg px-2.5 py-0.5 text-[11px] font-semibold text-ink-muted">
                      {q.source}
                    </span>
                  )}
                  {q.attempt && (
                    <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-accent-text">
                      {q.attempt}
                    </span>
                  )}
                  {!q.published && (
                    <span className="rounded-full bg-danger-soft px-2.5 py-0.5 text-[11px] font-semibold text-danger">
                      Draft
                    </span>
                  )}
                </div>
              </div>

              <div
                className="cs-study-note"
                dangerouslySetInnerHTML={{ __html: q.question_html }}
              />

              <details
                className="cs-question-details rounded-2xl border border-border bg-bg"
                open={isOpen}
                onToggle={(e) => {
                  const openNow = (e.currentTarget as HTMLDetailsElement).open;
                  setOpenMap((prev) =>
                    prev[q.id] === openNow ? prev : { ...prev, [q.id]: openNow }
                  );
                }}
              >
                <summary className="no-print flex items-center justify-between gap-2 px-4 py-3 text-sm font-semibold text-primary-text select-none hover:bg-surface-muted/50 rounded-2xl">
                  <span>{isOpen ? "Hide answer" : "Show answer"}</span>
                  <ChevronDown
                    className={`h-4 w-4 transition-transform ${
                      isOpen ? "rotate-180" : ""
                    }`}
                    aria-hidden="true"
                  />
                </summary>
                <div className="border-t border-border px-4 py-4">
                  <p className="mb-2 text-xs font-bold uppercase tracking-wider text-success-text">
                    Answer
                  </p>
                  <div
                    className="cs-study-note"
                    dangerouslySetInnerHTML={{ __html: q.answer_html }}
                  />
                </div>
              </details>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
