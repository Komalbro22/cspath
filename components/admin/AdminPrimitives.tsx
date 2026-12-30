"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ChevronRight,
  Loader2,
  Trash2,
} from "lucide-react";
import type { ActionResult } from "@/lib/supabase/adminActions";

export interface Crumb {
  label: string;
  href?: string;
}

export function Breadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-xs font-medium text-ink-muted">
      {items.map((item, idx) => (
        <span key={`${item.label}-${idx}`} className="inline-flex items-center gap-1">
          {idx > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
          {item.href ? (
            <Link href={item.href} className="hover:text-primary-text hover:underline">
              {item.label}
            </Link>
          ) : (
            <span className="text-ink font-semibold">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

export function PublishSwitch({
  published,
  label,
  onToggle,
}: {
  published: boolean;
  label: string;
  onToggle: (next: boolean) => Promise<ActionResult>;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const handleClick = () => {
    setError(null);
    startTransition(async () => {
      const res = await onToggle(!published);
      if (res?.error) setError(res.error);
    });
  };

  return (
    <div className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        role="switch"
        aria-checked={published}
        aria-label={label}
        disabled={isPending}
        onClick={handleClick}
        className={`inline-flex h-8 items-center gap-2 rounded-full border px-2.5 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
          published
            ? "border-success/40 bg-success-soft text-success-text"
            : "border-border-strong bg-surface-muted text-ink-muted"
        }`}
      >
        <span
          className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
            published ? "bg-success" : "bg-border-strong"
          }`}
        >
          <span
            className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
              published ? "translate-x-3.5" : "translate-x-0.5"
            }`}
          />
        </span>
        {isPending ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        ) : (
          <span>{published ? "Published" : "Draft"}</span>
        )}
      </button>
      {error && (
        <span role="alert" className="text-[11px] font-medium text-danger max-w-[200px]">
          {error}
        </span>
      )}
    </div>
  );
}

export function MoveOrderButton({
  direction,
  disabled,
  label,
  onMove,
}: {
  direction: "up" | "down";
  disabled: boolean;
  label: string;
  onMove: () => Promise<ActionResult>;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const handleClick = () => {
    setError(null);
    startTransition(async () => {
      const res = await onMove();
      if (res?.error) setError(res.error);
    });
  };

  return (
    <div className="inline-flex flex-col items-center">
      <button
        type="button"
        disabled={disabled || isPending}
        aria-label={label}
        onClick={handleClick}
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface text-ink transition-colors hover:bg-surface-muted disabled:opacity-40 cursor-pointer"
      >
        {isPending ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        ) : direction === "up" ? (
          <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
        ) : (
          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
        )}
      </button>
      {error && (
        <span role="alert" className="sr-only">
          {error}
        </span>
      )}
    </div>
  );
}

/**
 * In-page confirmation modal before destructive deletes.
 * Clearly lists what child records will also be deleted.
 */
export function ConfirmDeleteButton({
  itemName,
  cascadeWarning,
  label = "Delete",
  onConfirm,
}: {
  itemName: string;
  cascadeWarning: string;
  label?: string;
  onConfirm: () => Promise<ActionResult>;
}) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const handleConfirm = () => {
    setError(null);
    startTransition(async () => {
      const res = await onConfirm();
      if (res?.error) {
        setError(res.error);
      } else {
        setOpen(false);
      }
    });
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
        aria-label={`${label} ${itemName}`}
        className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-surface px-2.5 text-xs font-semibold text-danger transition-colors hover:bg-danger-soft cursor-pointer"
      >
        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">{label}</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-delete-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-md rounded-3xl border border-border bg-surface p-6 shadow-xl space-y-4">
            <div className="flex items-start gap-3">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-danger-soft text-danger">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="space-y-1">
                <h3 id="confirm-delete-title" className="text-lg font-bold text-ink">
                  Delete &ldquo;{itemName}&rdquo;?
                </h3>
                <p className="text-sm leading-relaxed text-ink-muted">
                  {cascadeWarning}
                </p>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-border bg-danger-soft px-3.5 py-2.5 text-sm text-ink"
              >
                {error}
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
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-danger px-4 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60 cursor-pointer"
              >
                {isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                Yes, delete
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
