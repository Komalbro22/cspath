"use client";

import { useState, useTransition } from "react";
import { Ban, CheckCircle2, Loader2 } from "lucide-react";
import { setUserBlockedAction } from "@/lib/supabase/adminManagementActions";

export function UserBlockControl({
  userId,
  userLabel,
  isBlocked,
}: {
  userId: string;
  userLabel: string;
  isBlocked: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [feedback, setFeedback] = useState<{ error?: string; ok?: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const nextBlocked = !isBlocked;

  const handleConfirm = () => {
    setFeedback(null);
    startTransition(async () => {
      const res = await setUserBlockedAction(userId, nextBlocked, reason);
      if (res.error) {
        setFeedback({ error: res.error });
      } else {
        setFeedback({ ok: res.message ?? "Status updated." });
        setReason("");
        setOpen(false);
      }
    });
  };

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => {
          setFeedback(null);
          setOpen(true);
        }}
        className={`inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors cursor-pointer ${
          isBlocked
            ? "bg-success text-white hover:opacity-90"
            : "border border-border-strong bg-surface text-danger hover:bg-danger-soft"
        }`}
      >
        {isBlocked ? (
          <>
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            Unblock student
          </>
        ) : (
          <>
            <Ban className="h-4 w-4" aria-hidden="true" />
            Block student
          </>
        )}
      </button>

      {feedback?.ok && (
        <p role="status" className="text-xs font-semibold text-success-text">
          {feedback.ok}
        </p>
      )}
      {feedback?.error && !open && (
        <p role="alert" className="text-xs font-semibold text-danger">
          {feedback.error}
        </p>
      )}

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="block-user-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-md rounded-3xl border border-border bg-surface p-6 shadow-xl space-y-4">
            <h2 id="block-user-title" className="text-lg font-bold text-ink">
              {nextBlocked ? `Block ${userLabel}?` : `Unblock ${userLabel}?`}
            </h2>
            <p className="text-sm leading-relaxed text-ink-muted">
              {nextBlocked
                ? "Blocked students cannot change subjects, upload notes, or submit reports. Their data is preserved and this action is recorded in the audit log."
                : "This restores normal student access and records the unblock in the audit log."}
            </p>

            {nextBlocked && (
              <div className="space-y-1.5">
                <label
                  htmlFor="block-reason"
                  className="block text-xs font-semibold text-ink"
                >
                  Reason (optional, shown to student)
                </label>
                <textarea
                  id="block-reason"
                  rows={3}
                  maxLength={300}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Repeated spam submissions"
                  className="w-full rounded-xl border border-border-strong bg-bg px-3 py-2 text-sm text-ink placeholder:text-ink-muted"
                />
              </div>
            )}

            {feedback?.error && (
              <div
                role="alert"
                className="rounded-xl border border-border bg-danger-soft px-3.5 py-2.5 text-sm text-ink"
              >
                {feedback.error}
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isPending}
                onClick={() => setOpen(false)}
                className="h-10 rounded-xl border border-border-strong bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-muted cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={handleConfirm}
                className={`inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60 cursor-pointer ${
                  nextBlocked ? "bg-danger" : "bg-success"
                }`}
              >
                {isPending && (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                )}
                {nextBlocked ? "Confirm block" : "Confirm unblock"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
