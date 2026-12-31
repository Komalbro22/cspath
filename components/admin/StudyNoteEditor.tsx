"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  FileText,
  Loader2,
  Save,
} from "lucide-react";
import { ConfirmDeleteButton } from "./AdminPrimitives";
import {
  deleteStudyNoteAction,
  previewSanitizedHtmlAction,
  saveStudyNoteAction,
} from "@/lib/supabase/studyContentActions";
import type { StudyNoteRow } from "@/lib/supabase/types";

export function StudyNoteEditor({
  chapterId,
  chapterTitle,
  publicNotesUrl,
  existingNote,
}: {
  chapterId: string;
  chapterTitle: string;
  publicNotesUrl?: string;
  existingNote: StudyNoteRow | null;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(
    existingNote?.title ?? `${chapterTitle} — Study Notes`
  );
  const [summary, setSummary] = useState(existingNote?.summary ?? "");
  const [rawHtml, setRawHtml] = useState(existingNote?.sanitized_html ?? "");
  const [published, setPublished] = useState(existingNote?.published ?? false);
  const [previewHtml, setPreviewHtml] = useState<string | null>(
    existingNote?.sanitized_html ?? null
  );
  const [showPreview, setShowPreview] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [isPreviewing, setIsPreviewing] = useState(false);

  const handlePreview = async () => {
    setError(null);
    setIsPreviewing(true);
    try {
      const res = await previewSanitizedHtmlAction(rawHtml);
      if (res.error) {
        setError(res.error);
      } else {
        setPreviewHtml(res.html ?? "");
        setShowPreview(true);
      }
    } finally {
      setIsPreviewing(false);
    }
  };

  const handleSave = (nextPublished: boolean) => {
    setError(null);
    setSuccess(null);
    setPublished(nextPublished);

    startTransition(async () => {
      const res = await saveStudyNoteAction({
        chapterId,
        title,
        summary,
        rawHtml,
        published: nextPublished,
      });

      if (res.error) {
        setError(res.error);
      } else {
        if (res.sanitizedHtml) {
          setRawHtml(res.sanitizedHtml);
          setPreviewHtml(res.sanitizedHtml);
        }
        setSuccess(res.message ?? "Study note saved.");
        router.refresh();
      }
    });
  };

  return (
    <section className="rounded-3xl border border-border bg-surface p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="flex items-center gap-2 text-xl font-bold text-ink">
            <FileText className="h-5 w-5 text-primary-text" aria-hidden="true" />
            Study notes (HTML)
          </h2>
          <p className="text-xs text-ink-muted">
            Paste partial or full Gemini HTML (headings, tables, callout boxes,
            colored badges, and inline SVG diagrams are preserved safely).
            Scripts, iframes, event handlers, forms, and unsafe CSS are stripped
            on the server.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {existingNote && (
            <span
              className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                existingNote.published
                  ? "bg-success-soft text-success-text"
                  : "bg-surface-muted text-ink-muted"
              }`}
            >
              {existingNote.published ? "Published" : "Draft"}
            </span>
          )}
          {existingNote && publicNotesUrl && (
            <a
              href={publicNotesUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8 items-center gap-1 rounded-full border border-border-strong bg-bg px-3 text-xs font-semibold text-ink hover:bg-surface-muted"
            >
              Open /notes
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          )}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-xs font-semibold text-ink-muted">
          <span>Note title</span>
          <input
            type="text"
            maxLength={160}
            disabled={isPending}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Study note title"
            className="h-10 w-full rounded-xl border border-border-strong bg-bg px-3 text-sm font-normal text-ink"
          />
        </label>
        <label className="space-y-1 text-xs font-semibold text-ink-muted">
          <span>Short summary (SEO meta description)</span>
          <input
            type="text"
            maxLength={320}
            disabled={isPending}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="Concise summary for search engines & cards"
            className="h-10 w-full rounded-xl border border-border-strong bg-bg px-3 text-sm font-normal text-ink"
          />
        </label>
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="study-note-html"
            className="text-xs font-semibold text-ink-muted"
          >
            Partial HTML content
          </label>
          <button
            type="button"
            disabled={isPreviewing}
            onClick={handlePreview}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border-strong bg-bg px-3 text-xs font-semibold text-ink hover:bg-surface-muted cursor-pointer disabled:opacity-60"
          >
            {isPreviewing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Sanitize &amp; preview
          </button>
        </div>

        <textarea
          id="study-note-html"
          rows={10}
          disabled={isPending}
          value={rawHtml}
          onChange={(e) => setRawHtml(e.target.value)}
          placeholder="<h2>Key concepts</h2><p>Paste partial HTML here...</p>"
          className="w-full rounded-2xl border border-border-strong bg-bg p-3.5 font-mono text-xs leading-relaxed text-ink"
        />
      </div>

      {showPreview && (
        <div className="space-y-2 rounded-2xl border border-border bg-bg p-4 sm:p-6">
          <div className="flex items-center justify-between gap-2 border-b border-border pb-2">
            <p className="text-xs font-bold uppercase tracking-wider text-primary-text">
              Server-sanitized live preview
            </p>
            <button
              type="button"
              onClick={() => setShowPreview(false)}
              className="text-xs font-semibold text-ink-muted hover:text-ink cursor-pointer"
            >
              Hide preview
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
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isPending}
            onClick={() => handleSave(false)}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-border-strong bg-bg px-4 text-sm font-semibold text-ink hover:bg-surface-muted disabled:opacity-60 cursor-pointer"
          >
            {isPending && !published && (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            )}
            Save draft
          </button>
          <button
            type="button"
            disabled={isPending}
            onClick={() => handleSave(true)}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-60 cursor-pointer"
          >
            {isPending && published ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="h-4 w-4" aria-hidden="true" />
            )}
            Publish study note
          </button>
        </div>

        {existingNote && (
          <ConfirmDeleteButton
            itemName={existingNote.title}
            cascadeWarning="Deletes this HTML study note from the chapter. External note links and PDFs are unaffected."
            onConfirm={async () => {
              const res = await deleteStudyNoteAction(chapterId);
              if (res.ok) {
                setRawHtml("");
                setSummary("");
                setPreviewHtml(null);
                setShowPreview(false);
                router.refresh();
              }
              return res;
            }}
          />
        )}
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-border bg-danger-soft px-3.5 py-2.5 text-sm text-ink">
          {error}
        </div>
      )}
      {success && (
        <div role="status" className="flex items-center gap-2 rounded-xl border border-border bg-success-soft px-3.5 py-2.5 text-sm text-success-text">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          {success}
        </div>
      )}
    </section>
  );
}
