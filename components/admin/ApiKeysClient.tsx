"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Check, Copy, KeyRound, Loader2, ShieldAlert } from "lucide-react";
import { ConfirmDeleteButton } from "./AdminPrimitives";
import { API_SCOPES, type ApiScope } from "@/lib/api/scopes";
import { formatISTDate } from "@/lib/date";
import {
  createApiKeyAction,
  revokeApiKeyAction,
} from "@/lib/supabase/apiKeyActions";

export interface AdminApiKeySummary {
  id: string;
  name: string;
  key_prefix: string;
  scopes: string[];
  revoked_at: string | null;
  last_used_at: string | null;
  created_at: string;
}

const MUSE_FULL_PRESET: ApiScope[] = [
  "courses:read",
  "chapters:write",
  "notes:write",
  "study_notes:write",
  "questions:write",
  "formats:write",
  "quiz_questions:write",
  "lectures:write",
  "lectures:freshness",
  "lectures:update_notes",
  "updates:write",
  "submissions:write",
  "reports:write",
  "contributors:write",
  "roles:write",
  "audit:read",
  "analytics:read",
];

const CONTENT_WRITER_PRESET: ApiScope[] = [
  "courses:read",
  "chapters:write",
  "notes:write",
  "study_notes:write",
  "questions:write",
  "formats:write",
  "quiz_questions:write",
  "lectures:write",
  "updates:write",
  "analytics:read",
];

const ANALYST_PRESET: ApiScope[] = [
  "courses:read",
  "chapters:read",
  "notes:read",
  "study_notes:read",
  "questions:read",
  "formats:read",
  "quiz_questions:read",
  "lectures:read",
  "updates:read",
  "submissions:read",
  "reports:read",
  "contributors:read",
  "audit:read",
  "analytics:read",
];

export function ApiKeysClient({
  keys,
  tableReady,
}: {
  keys: AdminApiKeySummary[];
  tableReady: boolean;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [selectedScopes, setSelectedScopes] = useState<string[]>(CONTENT_WRITER_PRESET);
  const [createdKey, setCreatedKey] = useState<{ rawKey: string; prefix: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const toggleScope = (scope: string) => {
    setSelectedScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
    );
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCreatedKey(null);
    setCopied(false);

    startTransition(async () => {
      const res = await createApiKeyAction({ name, scopes: selectedScopes });
      if (res.error) {
        setError(res.error);
      } else if (res.rawKey) {
        setCreatedKey({ rawKey: res.rawKey, prefix: res.keyPrefix ?? "" });
        setName("");
        router.refresh();
      }
    });
  };

  const handleCopy = async () => {
    if (!createdKey) return;
    try {
      await navigator.clipboard.writeText(createdKey.rawKey);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored; raw key remains visible for manual copy.
    }
  };

  return (
    <div className="space-y-6">
      {!tableReady && (
        <div
          role="alert"
          className="rounded-2xl border border-border bg-accent-soft px-4 py-3 text-xs font-medium text-ink"
        >
          Run <code>supabase/migrations/20270101000500_content_api.sql</code> in
          Supabase SQL Editor before creating API keys.
        </div>
      )}

      {createdKey && (
        <div
          role="alert"
          className="rounded-3xl border border-success/40 bg-success-soft/60 p-5 space-y-3"
        >
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-success-text" aria-hidden="true" />
            <div className="space-y-1">
              <p className="text-sm font-bold text-ink">
                Copy this API key now — it will NEVER be shown again.
              </p>
              <p className="text-xs text-ink-muted">
                Only its SHA-256 hash is stored in the database. Pass it in requests
                as <code>Authorization: Bearer {"<key>"}</code>.
              </p>
            </div>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <code className="flex-1 break-all rounded-xl border border-border bg-surface px-3.5 py-2.5 font-mono text-xs text-ink">
              {createdKey.rawKey}
            </code>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-semibold text-white hover:bg-primary-hover cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  Copy key
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {tableReady && (
        <form
          onSubmit={handleCreate}
          className="rounded-3xl border border-border bg-surface p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
              <KeyRound className="h-5 w-5 text-primary-text" aria-hidden="true" />
              Create scoped API key
            </h2>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSelectedScopes(MUSE_FULL_PRESET)}
                className="rounded-full border border-primary/40 bg-primary-soft px-3 py-1 text-xs font-semibold text-primary-text hover:opacity-90 cursor-pointer"
              >
                Muse AI (Full Content + Mod)
              </button>
              <button
                type="button"
                onClick={() => setSelectedScopes(CONTENT_WRITER_PRESET)}
                className="rounded-full border border-border-strong bg-bg px-3 py-1 text-xs font-semibold text-ink hover:bg-surface-muted cursor-pointer"
              >
                Content writer preset
              </button>
              <button
                type="button"
                onClick={() => setSelectedScopes(ANALYST_PRESET)}
                className="rounded-full border border-border-strong bg-bg px-3 py-1 text-xs font-semibold text-ink hover:bg-surface-muted cursor-pointer"
              >
                Read-only preset
              </button>
            </div>
          </div>

          <label className="block space-y-1 text-xs font-semibold text-ink-muted">
            <span>Key name</span>
            <input
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Study content assistant"
              className="h-10 w-full max-w-md rounded-xl border border-border-strong bg-bg px-3 text-sm font-normal text-ink"
            />
          </label>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-ink-muted">
              Scopes (note: <code>*:write</code> also grants <code>*:read</code>)
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {API_SCOPES.map((scope) => (
                <label
                  key={scope}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-mono cursor-pointer ${
                    selectedScopes.includes(scope)
                      ? "border-primary bg-primary-soft/50 text-ink"
                      : "border-border bg-bg text-ink-muted"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={selectedScopes.includes(scope)}
                    onChange={() => toggleScope(scope)}
                    className="h-3.5 w-3.5 accent-primary"
                  />
                  <span>{scope}</span>
                </label>
              ))}
            </div>
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-danger">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={isPending || selectedScopes.length === 0}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-50 cursor-pointer"
          >
            {isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            Generate API key
          </button>
        </form>
      )}

      <section className="overflow-hidden rounded-3xl border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border bg-surface-muted/60 px-6 py-4">
          <h2 className="text-base font-bold text-ink">Existing API keys</h2>
          <span className="text-xs font-semibold text-ink-muted tabular-nums">
            {keys.length} total
          </span>
        </div>

        {keys.length === 0 ? (
          <p className="p-6 text-sm text-ink-muted">
            No API keys created yet. Use the form above to issue a scoped key.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-border bg-bg text-xs font-semibold uppercase tracking-wider text-ink-muted">
                <tr>
                  <th className="px-6 py-3">Name &amp; prefix</th>
                  <th className="px-4 py-3">Scopes</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-4 py-3">Last used</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-6 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {keys.map((k) => {
                  const revoked = Boolean(k.revoked_at);
                  return (
                    <tr key={k.id}>
                      <td className="px-6 py-4">
                        <p className="font-semibold text-ink">{k.name}</p>
                        <code className="text-xs text-ink-muted">{k.key_prefix}</code>
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex flex-wrap gap-1 max-w-xs">
                          {k.scopes.map((s) => (
                            <span
                              key={s}
                              className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] text-ink-muted"
                            >
                              {s}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-4 text-xs text-ink-muted tabular-nums">
                        {formatISTDate(k.created_at)}
                      </td>
                      <td className="px-4 py-4 text-xs text-ink-muted tabular-nums">
                        {k.last_used_at ? formatISTDate(k.last_used_at) : "Never"}
                      </td>
                      <td className="px-4 py-4">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            revoked
                              ? "bg-danger-soft text-danger"
                              : "bg-success-soft text-success-text"
                          }`}
                        >
                          {revoked ? "Revoked" : "Active"}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        {!revoked && (
                          <ConfirmDeleteButton
                            itemName={k.name}
                            cascadeWarning="Revoking immediately stops any assistant or script using this key. Existing audit logs are preserved."
                            onConfirm={async () => {
                              const res = await revokeApiKeyAction(k.id, k.name);
                              if (res.ok) router.refresh();
                              return res;
                            }}
                          />
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
