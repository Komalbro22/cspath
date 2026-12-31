"use client";

import { useState, useTransition } from "react";
import { Check, Loader2, X } from "lucide-react";
import { reviewSubmissionAction } from "@/lib/supabase/communityActions";

export function SubmissionReviewControls({
  submissionId,
  title,
  currentStatus,
}: {
  submissionId: string;
  title: string;
  currentStatus: string;
}) {
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [feedback, setFeedback] = useState<{ error?: string; ok?: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleApprove = () => {
    setFeedback(null);
    startTransition(async () => {
      const res = await reviewSubmissionAction(submissionId, "approve");
      if (res.error) setFeedback({ error: res.error });
      else setFeedback({ ok: res.message ?? "Approved." });
    });
  };

  const handleReject = () => {
    setFeedback(null);
    if (reason.trim().length < 3) {
      setFeedback({ error: "Please enter a short rejection reason." });
      return;
    }
    startTransition(async () => {
      const res = await reviewSubmissionAction(submissionId, "reject", reason);
      if (res.error) {
        setFeedback({ error: res.error });
      } else {
        setFeedback({ ok: res.message ?? "Rejected." });
        setReason("");
        setRejectOpen(false);
      }
    });
  };

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        {currentStatus !== "approved" && (
          <button
            type="button"
            disabled={isPending}
            onClick={handleApprove}
            className="inline-flex h-8 items-center gap-1 rounded-lg bg-success px-3 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Approve
          </button>
        )}
        {currentStatus !== "rejected" && (
          <button
            type="button"
            disabled={isPending}
            onClick={() => {
              setFeedback(null);
              setRejectOpen(true);
            }}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-border-strong bg-surface px-3 text-xs font-semibold text-danger hover:bg-danger-soft disabled:opacity-50 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Reject
          </button>
        )}
      </div>

      {feedback?.ok && (
        <p role="status" className="text-xs font-semibold text-success-text">
          {feedback.ok}
        </p>
      )}
      {feedback?.error && !rejectOpen && (
        <p role="alert" className="text-xs font-semibold text-danger">
          {feedback.error}
        </p>
      )}

      {rejectOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={`reject-title-${submissionId}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-md rounded-3xl border border-border bg-surface p-6 shadow-xl space-y-4">
            <h3 id={`reject-title-${submissionId}`} className="text-lg font-bold text-ink">
              Reject &ldquo;{title}&rdquo;?
            </h3>
            <p className="text-sm text-ink-muted">
              This reason will be shown to the student on their submission status list.
            </p>
            <div className="space-y-1.5">
              <label htmlFor={`reject-reason-${submissionId}`} className="block text-xs font-semibold text-ink">
                Rejection reason (required)
              </label>
              <textarea
                id={`reject-reason-${submissionId}`}
                rows={3}
                maxLength={400}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Copyrighted material / unreadable scan / wrong chapter"
                className="w-full rounded-xl border border-border-strong bg-bg px-3 py-2 text-sm text-ink placeholder:text-ink-muted"
              />
            </div>

            {feedback?.error && (
              <div role="alert" className="rounded-xl border border-border bg-danger-soft px-3 py-2 text-xs text-ink">
                {feedback.error}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={isPending}
                onClick={() => setRejectOpen(false)}
                className="h-9 rounded-xl border border-border-strong bg-surface px-4 text-xs font-semibold text-ink hover:bg-surface-muted cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={handleReject}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-danger px-4 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                Confirm reject
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
