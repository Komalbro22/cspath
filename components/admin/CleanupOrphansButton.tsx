"use client";

import { useState } from "react";
import { Loader2, Trash2 } from "lucide-react";

export function CleanupOrphansButton({ orphanCount }: { orphanCount: number }) {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleCleanup = async () => {
    setLoading(true);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/admin/storage/cleanup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const json = (await res.json()) as { ok?: boolean; deleted?: number; error?: string };
      if (!res.ok) {
        throw new Error(json.error ?? "Cleanup failed.");
      }
      setMessage(`Cleaned up ${json.deleted ?? 0} unused PDF file(s).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Cleanup failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col items-start gap-1 sm:items-end">
      <button
        type="button"
        disabled={loading}
        onClick={handleCleanup}
        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border-strong bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-surface-muted disabled:opacity-50 cursor-pointer"
      >
        {loading ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        ) : (
          <Trash2 className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
        )}
        Clean unused PDFs ({orphanCount})
      </button>
      {message && (
        <span role="status" className="text-[11px] font-medium text-success-text">
          {message}
        </span>
      )}
      {error && (
        <span role="alert" className="text-[11px] font-medium text-danger">
          {error}
        </span>
      )}
    </div>
  );
}
