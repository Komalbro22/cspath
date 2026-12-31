"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Loader2, Trash2 } from "lucide-react";

export function DeleteAccountSection({ isAdmin }: { isAdmin: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleDelete = async () => {
    setError(null);
    if (confirmText.trim() !== "DELETE") {
      setError('Type "DELETE" exactly to confirm.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/account/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: confirmText.trim() }),
      });

      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Could not delete your account.");
        setLoading(false);
        return;
      }

      router.push("/?account_deleted=1");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  };

  return (
    <section className="rounded-3xl border border-danger/30 bg-surface p-6 space-y-3">
      <div className="space-y-1">
        <h2 className="text-lg font-bold text-ink">Delete account</h2>
        {isAdmin ? (
          <p className="text-sm text-ink-muted">
            Admin accounts cannot be self-deleted from this page. Manage admin
            roles directly in Supabase SQL Editor.
          </p>
        ) : (
          <p className="text-sm text-ink-muted">
            Permanently deletes your login, profile, selected groups, papers,
            and elective choices. This cannot be undone.
          </p>
        )}
      </div>

      {!isAdmin && (
        <button
          type="button"
          onClick={() => {
            setError(null);
            setConfirmText("");
            setOpen(true);
          }}
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-danger/40 bg-danger-soft px-4 text-sm font-semibold text-danger hover:opacity-90 cursor-pointer"
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          Delete my account
        </button>
      )}

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-account-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-md rounded-3xl border border-border bg-surface p-6 shadow-xl space-y-4">
            <div className="flex items-start gap-3">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-danger-soft text-danger">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="space-y-1">
                <h3
                  id="delete-account-title"
                  className="text-lg font-bold text-ink"
                >
                  Delete your CS Path account?
                </h3>
                <p className="text-sm leading-relaxed text-ink-muted">
                  This permanently removes your account, profile, group
                  selections, active/removed papers, and elective choices. Type{" "}
                  <strong className="text-ink">DELETE</strong> below to confirm.
                </p>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-border bg-danger-soft px-3.5 py-2.5 text-sm font-medium text-ink"
              >
                {error}
              </div>
            )}

            <input
              type="text"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder="Type DELETE"
              aria-label="Type DELETE to confirm"
              disabled={loading}
              className="h-11 w-full rounded-xl border border-border-strong bg-bg px-3.5 text-sm text-ink"
            />

            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={loading}
                onClick={() => setOpen(false)}
                className="h-10 rounded-xl border border-border-strong bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-muted cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={loading || confirmText.trim() !== "DELETE"}
                onClick={handleDelete}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-danger px-4 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {loading && (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                )}
                Permanently delete
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
