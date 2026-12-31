"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  FileCode2,
  Loader2,
  Save,
} from "lucide-react";
import {
  ConfirmDeleteButton,
  MoveOrderButton,
  PublishSwitch,
} from "./AdminPrimitives";
import { swapOrderAction } from "@/lib/supabase/adminActions";
import {
  deleteFormatAction,
  previewSanitizedHtmlAction,
  saveFormatAction,
  toggleFormatPublishedAction,
} from "@/lib/supabase/studyContentActions";
import type { ChapterFormatRow } from "@/lib/supabase/types";

function FormatForm({
  chapterId,
  existing,
  onDone,
}: {
  chapterId: string;
  existing?: ChapterFormatRow;
  onDone?: () => void;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(existing?.title ?? "");
  const [summary, setSummary] = useState(existing?.summary ?? "");
  const [rawHtml, setRawHtml] = useState(existing?.sanitized_html ?? "");
  const [published, setPublished] = useState(existing?.published ?? false);
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handlePreview = async () => {
    setError(null);
    setPreviewing(true);
    try {
      const res = await previewSanitizedHtmlAction(rawHtml);
      if (res.error) setError(res.error);
      else setPreviewHtml(res.html ?? "");
    } finally {
      setPreviewing(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    startTransition(async () => {
      const res = await saveFormatAction({
        id: existing?.id,
        chapterId,
        title,
        summary,
        rawHtml,
        published,
      });

      if (res.error) {
        setError(res.error);
      } else {
        setSuccess(res.message ?? "Saved.");
        if (!existing) {
          setTitle("");
          setSummary("");
          setRawHtml("");
          setPreviewHtml(null);
        }
        onDone?.();
        router.refresh();
      }
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <input
          type="text"
          required
          minLength={3}
          maxLength={160}
          disabled={isPending}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Format title (e.g. Board Resolution for Appointment of Director)"
          className="h-10 rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink"
        />
        <input
          type="text"
          maxLength={320}
          disabled={isPending}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          placeholder="Short description (optional)"
          className="h-10 rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink"
        />
      </div>

      <label className="block space-y-1 text-xs font-semibold text-ink-muted">
        <span>Format HTML</span>
        <textarea
          rows={7}
          required
          disabled={isPending}
          value={rawHtml}
          onChange={(e) => setRawHtml(e.target.value)}
          placeholder="<h2>Specimen Resolution</h2><p>RESOLVED THAT...</p>"
          className="w-full rounded-xl border border-border-strong bg-bg p-3 font-mono text-xs font-normal text-ink"
        />
      </label>

      {previewHtml !== null && (
        <div className="rounded-2xl border border-border bg-bg p-4 space-y-2">
          <div className="flex items-center justify-between border-b border-border pb-2">
            <p className="text-xs font-bold uppercase tracking-wider text-primary-text">
              Sanitized preview
            </p>
            <button
              type="button"
              onClick={() => setPreviewHtml(null)}
              className="text-xs font-semibold text-ink-muted hover:text-ink cursor-pointer"
            >
              Hide
            </button>
          </div>
          {previewHtml ? (
            <div
              className="cs-study-note"
              dangerouslySetInnerHTML={{ __html: previewHtml }}
            />
          ) : (
            <p className="text-sm text-ink-muted">Nothing left after sanitization.</p>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="inline-flex items-center gap-2 text-sm text-ink cursor-pointer">
          <input
            type="checkbox"
            disabled={isPending}
            checked={published}
            onChange={(e) => setPublished(e.target.checked)}
            className="h-4 w-4 accent-primary"
          />
          {existing ? "Published" : "Publish immediately"}
        </label>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={previewing}
            onClick={handlePreview}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border-strong bg-bg px-3 text-xs font-semibold text-ink hover:bg-surface-muted cursor-pointer disabled:opacity-60"
          >
            {previewing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Preview
          </button>
          <button
            type="submit"
            disabled={isPending}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-60 cursor-pointer"
          >
            {isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {existing ? "Save format" : "Add format"}
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-border bg-danger-soft px-3 py-2 text-xs text-ink">
          {error}
        </div>
      )}
      {success && (
        <div role="status" className="flex items-center gap-1.5 rounded-xl border border-border bg-success-soft px-3 py-2 text-xs text-success-text">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {success}
        </div>
      )}
    </form>
  );
}

export function ChapterFormatsManager({
  chapterId,
  publicFormatsUrl,
  formats,
}: {
  chapterId: string;
  publicFormatsUrl?: string;
  formats: ChapterFormatRow[];
}) {
  return (
    <section className="rounded-3xl border border-border bg-surface p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="flex items-center gap-2 text-xl font-bold text-ink">
            <FileCode2 className="h-5 w-5 text-primary-text" aria-hidden="true" />
            Formats ({formats.length})
          </h2>
          <p className="text-xs text-ink-muted">
            Specimen resolutions, notices, agreements, and templates shown on
            the chapter&apos;s public <code>/formats</code> tab.
          </p>
        </div>

        {formats.length > 0 && publicFormatsUrl && (
          <a
            href={publicFormatsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-8 items-center gap-1 rounded-full border border-border-strong bg-bg px-3 text-xs font-semibold text-ink hover:bg-surface-muted"
          >
            Open /formats
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        )}
      </div>

      <div className="rounded-2xl border border-border bg-bg p-4">
        <p className="mb-3 text-sm font-bold text-ink">Add new format</p>
        <FormatForm chapterId={chapterId} />
      </div>

      {formats.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border bg-bg p-5 text-sm text-ink-muted">
          No formats added yet. Add a specimen resolution, agreement, or
          template above.
        </p>
      ) : (
        <ul className="space-y-3">
          {formats.map((fmt, idx) => {
            const prev = idx > 0 ? formats[idx - 1] : null;
            const next = idx < formats.length - 1 ? formats[idx + 1] : null;
            return (
              <li
                key={fmt.id}
                className="rounded-2xl border border-border bg-bg p-4 space-y-3"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-sm font-bold text-ink break-words">
                      {fmt.title}
                    </p>
                    {fmt.summary && (
                      <p className="text-xs text-ink-muted truncate">{fmt.summary}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <PublishSwitch
                      published={fmt.published}
                      label={`Toggle publish for ${fmt.title}`}
                      onToggle={(val) =>
                        toggleFormatPublishedAction(fmt.id, chapterId, val)
                      }
                    />
                    <MoveOrderButton
                      direction="up"
                      disabled={!prev}
                      label={`Move format ${idx + 1} up`}
                      onMove={() =>
                        swapOrderAction("chapter_formats", fmt.id, prev!.id, [
                          `/admin/chapters/${chapterId}`,
                        ])
                      }
                    />
                    <MoveOrderButton
                      direction="down"
                      disabled={!next}
                      label={`Move format ${idx + 1} down`}
                      onMove={() =>
                        swapOrderAction("chapter_formats", fmt.id, next!.id, [
                          `/admin/chapters/${chapterId}`,
                        ])
                      }
                    />
                    <ConfirmDeleteButton
                      itemName={fmt.title}
                      cascadeWarning="Permanently deletes this format template from the chapter."
                      onConfirm={() => deleteFormatAction(fmt.id, chapterId)}
                    />
                  </div>
                </div>

                <details className="rounded-xl border border-border bg-surface p-3">
                  <summary className="cursor-pointer text-xs font-semibold text-ink-muted">
                    Edit format
                  </summary>
                  <div className="pt-3">
                    <FormatForm key={fmt.updated_at} chapterId={chapterId} existing={fmt} />
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
