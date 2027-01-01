"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CheckCircle2, Loader2, Shield } from "lucide-react";
import { ROLE_LABELS, type AppRole } from "@/lib/contributions";
import { setUserRoleAction } from "@/lib/supabase/adminManagementActions";

const ASSIGNABLE_ROLES: Exclude<AppRole, "admin">[] = [
  "student",
  "contributor",
  "top_contributor",
  "moderator",
];

export function UserRoleControl({
  userId,
  currentRole,
}: {
  userId: string;
  currentRole: AppRole;
}) {
  const router = useRouter();
  const [role, setRole] = useState<string>(currentRole);
  const [reason, setReason] = useState("");
  const [feedback, setFeedback] = useState<{ error?: string; ok?: string } | null>(
    null
  );
  const [isPending, startTransition] = useTransition();

  if (currentRole === "admin") {
    return (
      <p className="text-xs text-ink-muted">
        Admin role can only be changed directly in Supabase SQL.
      </p>
    );
  }

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await setUserRoleAction(userId, role, reason);
      if (res.error) {
        setFeedback({ error: res.error });
      } else {
        setFeedback({ ok: res.message ?? "Role updated." });
        setReason("");
        router.refresh();
      }
    });
  };

  return (
    <form
      onSubmit={handleSave}
      className="flex flex-wrap items-end gap-3 rounded-2xl border border-border bg-surface p-4"
    >
      <div className="space-y-1 min-w-[180px]">
        <label
          htmlFor="user-role-select"
          className="flex items-center gap-1.5 text-xs font-semibold text-ink"
        >
          <Shield className="h-3.5 w-3.5 text-primary-text" aria-hidden="true" />
          Assign role
        </label>
        <select
          id="user-role-select"
          disabled={isPending}
          value={role}
          onChange={(e) => setRole(e.target.value)}
          className="h-9 w-full rounded-xl border border-border-strong bg-bg px-3 text-xs font-semibold text-ink"
        >
          {ASSIGNABLE_ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABELS[r]}
            </option>
          ))}
        </select>
      </div>

      <div className="flex-1 min-w-[200px] space-y-1">
        <label htmlFor="user-role-reason" className="block text-xs font-semibold text-ink">
          Audit note (optional)
        </label>
        <input
          id="user-role-reason"
          type="text"
          maxLength={300}
          disabled={isPending}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. Trusted reviewer for Executive papers"
          className="h-9 w-full rounded-xl border border-border-strong bg-bg px-3 text-xs text-ink"
        />
      </div>

      <button
        type="submit"
        disabled={isPending || role === currentRole}
        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
      >
        {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
        Save role
      </button>

      <p className="w-full text-[11px] text-ink-muted">
        Moderators can review submissions &amp; reports only (no emails, no user
        blocking, no API keys, no settings). Admin role is SQL-only.
      </p>

      {feedback?.ok && (
        <p role="status" className="w-full inline-flex items-center gap-1 text-xs font-semibold text-success-text">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          {feedback.ok}
        </p>
      )}
      {feedback?.error && (
        <p role="alert" className="w-full text-xs font-semibold text-danger">
          {feedback.error}
        </p>
      )}
    </form>
  );
}
