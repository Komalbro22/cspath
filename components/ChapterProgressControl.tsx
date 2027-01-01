"use client";

import { useState, useTransition } from "react";
import { CalendarClock, CheckCircle2, Loader2, RotateCw } from "lucide-react";
import {
  NEXT_REVISION_STATUS,
  PROGRESS_LABELS,
  PROGRESS_STATUSES,
  type ChapterProgressStatus,
} from "@/lib/progress";
import { setChapterProgressAction } from "@/lib/supabase/progressActions";

export function ChapterProgressControl({
  chapterId,
  chapterPath,
  initialStatus,
  initialNextDue,
  initialRevisionCount,
}: {
  chapterId: string;
  chapterPath: string;
  initialStatus: ChapterProgressStatus;
  initialNextDue: string | null;
  initialRevisionCount: number;
}) {
  const [status, setStatus] = useState<ChapterProgressStatus>(initialStatus);
  const [nextDue, setNextDue] = useState<string | null>(initialNextDue);
  const [revCount, setRevCount] = useState(initialRevisionCount);
  const [feedback, setFeedback] = useState<{ ok?: string; err?: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const updateTo = (target: ChapterProgressStatus) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await setChapterProgressAction(chapterId, target, chapterPath);
      if (res.error) {
        setFeedback({ err: res.error });
        return;
      }
      setStatus(res.status ?? target);
      setNextDue(res.nextRevisionDueAt ?? null);
      setRevCount(res.revisionCount ?? revCount);
      setFeedback({ ok: `Saved: ${PROGRESS_LABELS[res.status ?? target]}` });
    });
  };

  const quickTarget = NEXT_REVISION_STATUS[status] ?? "done";
  const quickLabel =
    status === "not_started" || status === "learning"
      ? "Mark done"
      : status === "revised_thrice"
        ? "Revise again (+30d)"
        : `Mark ${PROGRESS_LABELS[quickTarget].toLowerCase()}`;

  return (
    <div className="no-print rounded-2xl border border-border bg-surface p-4 sm:p-5 space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            Your progress
          </p>
          <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
            {nextDue ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-0.5 font-semibold text-accent-text tabular-nums">
                <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                Next revision: {nextDue}
              </span>
            ) : (
              <span>
                Mark done to schedule revisions (+1 / +7 / +21 / +30 days).
              </span>
            )}
            {revCount > 0 && (
              <span className="tabular-nums">· {revCount}× revised</span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="chapter-progress-select" className="sr-only">
            Chapter study status
          </label>
          <select
            id="chapter-progress-select"
            value={status}
            disabled={isPending}
            onChange={(e) => updateTo(e.target.value as ChapterProgressStatus)}
            className="h-9 rounded-xl border border-border-strong bg-bg px-3 text-xs font-semibold text-ink cursor-pointer disabled:opacity-60"
          >
            {PROGRESS_STATUSES.map((st) => (
              <option key={st} value={st}>
                {PROGRESS_LABELS[st]}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={isPending}
            onClick={() => updateTo(quickTarget)}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-primary px-3.5 text-xs font-semibold text-white transition-colors hover:bg-primary-hover disabled:opacity-60 cursor-pointer"
          >
            {isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : status === "not_started" || status === "learning" ? (
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {quickLabel}
          </button>
        </div>
      </div>

      {feedback?.ok && (
        <p role="status" className="text-xs font-medium text-success-text">
          {feedback.ok}
          {nextDue ? ` · next revision due ${nextDue}.` : "."}
        </p>
      )}
      {feedback?.err && (
        <p role="alert" className="text-xs font-medium text-danger">
          {feedback.err}
        </p>
      )}
    </div>
  );
}
