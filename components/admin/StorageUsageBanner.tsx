import Link from "next/link";
import { AlertTriangle, HardDrive } from "lucide-react";
import {
  formatBytes,
  STORAGE_LIMIT_BYTES,
  STORAGE_WARN_BYTES,
  type StorageUsagePayload,
} from "@/lib/format";

export function StorageUsageCard({
  usage,
  migrationError,
  showLinkToSubmissions = false,
}: {
  usage: StorageUsagePayload | null;
  migrationError?: boolean;
  showLinkToSubmissions?: boolean;
}) {
  const totalBytes = usage?.total_bytes ?? 0;
  const isWarning = totalBytes >= STORAGE_WARN_BYTES;
  const pct = Math.min(100, Math.round((totalBytes / STORAGE_LIMIT_BYTES) * 100));

  return (
    <section
      aria-label="Project storage usage"
      className={`rounded-2xl border p-5 space-y-3 ${
        isWarning
          ? "border-danger/40 bg-danger-soft/50"
          : "border-border bg-surface"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span
            className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
              isWarning
                ? "bg-danger-soft text-danger"
                : "bg-primary-soft text-primary-text"
            }`}
          >
            {isWarning ? (
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            ) : (
              <HardDrive className="h-4 w-4" aria-hidden="true" />
            )}
          </span>
          <div className="space-y-0.5">
            <h2 className="text-sm font-bold text-ink">
              Total project storage used (all buckets)
            </h2>
            {migrationError ? (
              <p className="text-xs text-ink-muted">
                Run{" "}
                <code className="break-all text-ink">
                  20261231000500_admin_storage_usage.sql
                </code>{" "}
                in Supabase SQL Editor to see live project storage totals.
              </p>
            ) : (
              <p className="text-xs text-ink-muted tabular-nums">
                <strong className="text-ink">{formatBytes(totalBytes)}</strong> of 1 GB
                ({pct}%) across {usage?.total_files ?? 0}{" "}
                {(usage?.total_files ?? 0) === 1 ? "file" : "files"} · Warn threshold:
                800 MB
              </p>
            )}
          </div>
        </div>

        {showLinkToSubmissions && (
          <Link
            href="/admin/submissions"
            className="inline-flex h-8 shrink-0 items-center rounded-lg border border-border-strong bg-bg px-3 text-xs font-semibold text-ink hover:bg-surface-muted"
          >
            Manage files →
          </Link>
        )}
      </div>

      {!migrationError && usage && (
        <>
          <div
            className="h-2.5 w-full overflow-hidden rounded-full bg-surface-muted"
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Project storage used"
          >
            <div
              className={`h-full rounded-full transition-all ${
                isWarning ? "bg-danger" : "bg-primary"
              }`}
              style={{ width: `${totalBytes > 0 ? Math.max(2, pct) : 0}%` }}
            />
          </div>

          {isWarning && (
            <div
              role="alert"
              className="rounded-xl border border-danger/40 bg-surface px-3.5 py-2.5 text-xs font-semibold text-danger"
            >
              Warning: Project storage has reached {formatBytes(totalBytes)} (800 MB
              threshold). Clean up unused PDFs or consider upgrading your Supabase
              storage plan before hitting the 1 GB limit.
            </div>
          )}

          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted tabular-nums">
            <span>
              Linked submissions:{" "}
              <strong className="text-ink">{formatBytes(usage.linked_bytes)}</strong> (
              {usage.linked_files})
            </span>
            <span>
              Unused PDFs:{" "}
              <strong className="text-ink">{formatBytes(usage.orphan_bytes)}</strong> (
              {usage.orphan_files})
            </span>
            {usage.buckets.map((b) => (
              <span key={b.bucket_id}>
                Bucket <code>{b.bucket_id}</code>:{" "}
                <strong className="text-ink">{formatBytes(b.bytes)}</strong> ({b.files})
              </span>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
