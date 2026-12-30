"use client";

import { useActionState, useEffect, useRef } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import type { ActionResult } from "@/lib/supabase/adminActions";

export function AdminActionForm({
  action,
  submitLabel,
  children,
  resetOnSuccess = false,
  onSuccess,
  className = "",
}: {
  action: (formData: FormData) => Promise<ActionResult | void>;
  submitLabel: string;
  children: React.ReactNode;
  resetOnSuccess?: boolean;
  onSuccess?: () => void;
  className?: string;
}) {
  const formRef = useRef<HTMLFormElement>(null);

  const [state, formAction, pending] = useActionState<
    { error?: string; ok?: boolean; message?: string; seq: number },
    FormData
  >(
    async (prev, formData) => {
      try {
        const res = await action(formData);
        if (res && res.error) {
          return { error: res.error, seq: prev.seq + 1 };
        }
        return {
          ok: true,
          message: res?.message ?? "Saved.",
          seq: prev.seq + 1,
        };
      } catch (err) {
        return {
          error: err instanceof Error ? err.message : "Action failed.",
          seq: prev.seq + 1,
        };
      }
    },
    { seq: 0 }
  );

  useEffect(() => {
    if (state.ok) {
      if (resetOnSuccess) {
        formRef.current?.reset();
      }
      onSuccess?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.seq]);

  return (
    <form ref={formRef} action={formAction} className={`space-y-4 ${className}`}>
      {state.error && (
        <div
          role="alert"
          className="rounded-xl border border-border bg-danger-soft px-3.5 py-2.5 text-sm font-medium text-ink"
        >
          {state.error}
        </div>
      )}
      {state.ok && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-border bg-success-soft px-3.5 py-2 text-xs font-semibold text-success-text"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{state.message ?? "Saved."}</span>
        </div>
      )}
      {children}
      <button
        type="submit"
        disabled={pending}
        className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-hover disabled:opacity-60 cursor-pointer"
      >
        {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        {submitLabel}
      </button>
    </form>
  );
}
