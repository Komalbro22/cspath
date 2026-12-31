"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Flag, Loader2, X } from "lucide-react";
import { submitReportAction } from "@/lib/supabase/communityActions";
import type { ReportItemType, ReportKind } from "@/lib/supabase/types";

export function ReportButton({
  itemType,
  itemId,
  itemTitle,
  signedIn,
}: {
  itemType: ReportItemType;
  itemId: string;
  itemTitle: string;
  signedIn: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<ReportKind>("copyright");
  const [details, setDetails] = useState("");
  const [feedback, setFeedback] = useState<{ error?: string; ok?: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (kind === "copyright" && details.trim().length < 10) {
      setFeedback({
        error: "Please describe the copyright concern (at least 10 characters).",
      });
      return;
    }

    startTransition(async () => {
      const res = await submitReportAction(itemType, itemId, kind, details);
      if (res.error) {
        setFeedback({ error: res.error });
      } else {
        setFeedback({ ok: res.message ?? "Report submitted." });
        setDetails("");
      }
    });
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setFeedback(null);
          setOpen(true);
        }}
        className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-border bg-bg px-2.5 text-xs font-medium text-ink-muted hover:text-danger hover:border-border-strong cursor-pointer"
        aria-label={`Report ${itemTitle}`}
      >
        <Flag className="h-3.5 w-3.5" aria-hidden="true" />
        Report
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={`report-title-${itemId}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-md rounded-3xl border border-border bg-surface p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3
                  id={`report-title-${itemId}`}
                  className="text-lg font-bold text-ink"
                >
                  Report {itemType}
                </h3>
                <p className="text-xs text-ink-muted truncate max-w-[300px]">
                  {itemTitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close report dialog"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-muted hover:text-ink cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {!signedIn ? (
              <div className="space-y-4 text-sm text-ink-muted">
                <p>Please sign in to report a video, note link, or community submission.</p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="h-9 rounded-xl border border-border bg-surface px-4 text-xs font-semibold text-ink cursor-pointer"
                  >
                    Cancel
                  </button>
                  <Link
                    href="/login"
                    className="inline-flex h-9 items-center rounded-xl bg-primary px-4 text-xs font-semibold text-white hover:bg-primary-hover"
                  >
                    Sign in
                  </Link>
                </div>
              </div>
            ) : feedback?.ok ? (
              <div className="space-y-4">
                <div
                  role="status"
                  className="rounded-xl border border-border bg-success-soft p-3.5 text-sm text-success-text"
                >
                  {feedback.ok}
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="h-9 rounded-xl bg-primary px-4 text-xs font-semibold text-white cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor={`report-kind-${itemId}`}
                    className="block text-xs font-semibold text-ink"
                  >
                    Reason
                  </label>
                  <select
                    id={`report-kind-${itemId}`}
                    value={kind}
                    onChange={(e) => setKind(e.target.value as ReportKind)}
                    className="h-10 w-full rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink"
                  >
                    <option value="copyright">Copyright / unauthorized copy</option>
                    <option value="error">Broken link or factual error</option>
                    <option value="spam">Spam or irrelevant</option>
                    <option value="other">Other</option>
                  </select>
                </div>

                {kind === "copyright" && (
                  <p className="rounded-xl border border-border bg-accent-soft px-3 py-2 text-xs text-ink-muted">
                    Reported copyright items are hidden while we review them (unless
                    already reviewed and restored by an admin). Limit: 3 copyright
                    reports per day.
                  </p>
                )}

                <div className="space-y-1.5">
                  <label
                    htmlFor={`report-details-${itemId}`}
                    className="block text-xs font-semibold text-ink"
                  >
                    Details {kind === "copyright" ? "(required, min 10 characters)" : "(optional)"}
                  </label>
                  <textarea
                    id={`report-details-${itemId}`}
                    rows={3}
                    maxLength={1000}
                    required={kind === "copyright"}
                    value={details}
                    onChange={(e) => setDetails(e.target.value)}
                    placeholder="Share the original source URL or explain the issue..."
                    className="w-full rounded-xl border border-border-strong bg-bg px-3 py-2 text-sm text-ink placeholder:text-ink-muted"
                  />
                </div>

                {feedback?.error && (
                  <div
                    role="alert"
                    className="rounded-xl border border-border bg-danger-soft px-3 py-2 text-xs text-ink"
                  >
                    {feedback.error}
                  </div>
                )}

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => setOpen(false)}
                    className="h-9 rounded-xl border border-border-strong bg-surface px-4 text-xs font-semibold text-ink hover:bg-surface-muted cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isPending}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-danger px-4 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60 cursor-pointer"
                  >
                    {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                    Submit report
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
