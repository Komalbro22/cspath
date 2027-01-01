"use client";

import { useState, useTransition } from "react";
import { Check, Loader2, Trash2 } from "lucide-react";
import { resolveReportAction } from "@/lib/supabase/communityActions";

export function ReportResolveControls({
  reportId,
  itemLabel,
  currentStatus,
}: {
  reportId: string;
  itemLabel: string;
  currentStatus: string;
}) {
  const [note, setNote] = useState("");
  const [helpfulReport, setHelpfulReport] = useState(false);
  const [feedback, setFeedback] = useState<{ error?: string; ok?: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  if (currentStatus !== "open") {
    return (
      <span className="rounded-full bg-surface-muted px-2.5 py-1 text-xs font-semibold text-ink-muted">
        {currentStatus === "resolved_kept" ? "Resolved: Kept" : "Resolved: Removed"}
      </span>
    );
  }

  const run = (resolution: "keep" | "remove") => {
    setFeedback(null);
    startTransition(async () => {
      const res = await resolveReportAction(
        reportId,
        resolution,
        note,
        resolution === "remove" ? helpfulReport : false
      );
      if (res.error) setFeedback({ error: res.error });
      else setFeedback({ ok: res.message ?? "Report resolved." });
    });
  };

  return (
    <div className="space-y-2 w-full sm:w-64">
      <input
        type="text"
        maxLength={400}
        disabled={isPending}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Resolution note (optional)"
        aria-label={`Resolution note for ${itemLabel}`}
        className="h-8 w-full rounded-lg border border-border-strong bg-bg px-2.5 text-xs text-ink placeholder:text-ink-muted"
      />
      <label className="flex items-center gap-2 text-[11px] text-ink-muted cursor-pointer">
        <input
          type="checkbox"
          checked={helpfulReport}
          disabled={isPending}
          onChange={(e) => setHelpfulReport(e.target.checked)}
          className="h-3.5 w-3.5 rounded accent-primary"
        />
        Award +5 pts if removing (helpful report)
      </label>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={isPending}
          onClick={() => run("keep")}
          className="inline-flex h-8 items-center gap-1 rounded-lg bg-success px-3 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
        >
          {isPending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          Keep &amp; restore
        </button>
        <button
          type="button"
          disabled={isPending}
          onClick={() => run("remove")}
          className="inline-flex h-8 items-center gap-1 rounded-lg border border-border-strong bg-surface px-3 text-xs font-semibold text-danger hover:bg-danger-soft disabled:opacity-50 cursor-pointer"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          Remove
        </button>
      </div>
      {feedback?.ok && (
        <p role="status" className="text-[11px] font-semibold text-success-text">
          {feedback.ok}
        </p>
      )}
      {feedback?.error && (
        <p role="alert" className="text-[11px] font-semibold text-danger">
          {feedback.error}
        </p>
      )}
    </div>
  );
}
