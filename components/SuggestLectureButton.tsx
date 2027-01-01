"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { CheckCircle2, Loader2, PlayCircle, PlusCircle, X } from "lucide-react";
import { submitLectureSuggestionAction } from "@/lib/supabase/communityActions";
import { buildYouTubeEmbedUrl, parseYouTubeId } from "@/lib/validation";

export function SuggestLectureButton({
  chapterId,
  chapterTitle,
  chapterPath,
  signedIn,
}: {
  chapterId: string;
  chapterTitle: string;
  chapterPath: string;
  signedIn: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [title, setTitle] = useState("");
  const [facultyName, setFacultyName] = useState("");
  const [reasonNote, setReasonNote] = useState("");
  const [attemptTag, setAttemptTag] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const previewId = useMemo(() => {
    const trimmed = youtubeUrl.trim();
    if (!trimmed) return null;
    if (
      !trimmed.includes("youtube.com") &&
      !trimmed.includes("youtu.be") &&
      !trimmed.includes("youtube-nocookie.com")
    ) {
      return null;
    }
    return parseYouTubeId(trimmed);
  }, [youtubeUrl]);

  const handleClose = () => {
    setOpen(false);
    setError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!previewId) {
      setError("Paste a valid youtube.com or youtu.be link so we can preview it.");
      return;
    }

    startTransition(async () => {
      const res = await submitLectureSuggestionAction({
        chapterId,
        youtubeUrl,
        title,
        facultyName,
        reasonNote,
        attemptTag,
      });

      if (res.error) {
        setError(res.error);
      } else {
        setSuccess(
          res.message ??
            "Suggestion submitted for review! You'll earn points when it is approved."
        );
        setYoutubeUrl("");
        setTitle("");
        setFacultyName("");
        setReasonNote("");
        setAttemptTag("");
      }
    });
  };

  if (!signedIn) {
    return (
      <Link
        href={`/login?next=${encodeURIComponent(chapterPath)}`}
        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border-strong bg-surface px-3.5 text-xs font-semibold text-ink transition-colors hover:bg-surface-muted"
      >
        <PlusCircle className="h-3.5 w-3.5 text-primary-text" aria-hidden="true" />
        Suggest a better lecture
      </Link>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setSuccess(null);
          setError(null);
          setOpen(true);
        }}
        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border-strong bg-surface px-3.5 text-xs font-semibold text-ink transition-colors hover:bg-surface-muted cursor-pointer"
      >
        <PlusCircle className="h-3.5 w-3.5 text-primary-text" aria-hidden="true" />
        Suggest a better lecture
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="suggest-lecture-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 overflow-y-auto"
        >
          <div className="my-8 w-full max-w-lg rounded-3xl border border-border bg-surface p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h3
                  id="suggest-lecture-title"
                  className="flex items-center gap-2 text-lg font-bold text-ink"
                >
                  <PlayCircle className="h-5 w-5 text-primary-text" aria-hidden="true" />
                  Suggest a lecture
                </h3>
                <p className="text-xs text-ink-muted">
                  Chapter: <strong className="text-ink">{chapterTitle}</strong> · Earn
                  points when approved.
                </p>
              </div>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Close modal"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-bg text-ink-muted hover:text-ink cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {success ? (
              <div className="space-y-4">
                <div
                  role="status"
                  className="flex items-start gap-2.5 rounded-2xl border border-success/40 bg-success-soft/60 p-4 text-sm text-ink"
                >
                  <CheckCircle2
                    className="mt-0.5 h-5 w-5 shrink-0 text-success-text"
                    aria-hidden="true"
                  />
                  <span>{success}</span>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setSuccess(null)}
                    className="h-9 rounded-xl border border-border-strong bg-bg px-4 text-xs font-semibold text-ink hover:bg-surface-muted cursor-pointer"
                  >
                    Suggest another
                  </button>
                  <button
                    type="button"
                    onClick={handleClose}
                    className="h-9 rounded-xl bg-primary px-4 text-xs font-semibold text-white hover:bg-primary-hover cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <label className="block space-y-1 text-xs font-semibold text-ink">
                  <span>YouTube URL *</span>
                  <input
                    type="url"
                    required
                    disabled={isPending}
                    value={youtubeUrl}
                    onChange={(e) => setYoutubeUrl(e.target.value)}
                    placeholder="https://www.youtube.com/watch?v=... or https://youtu.be/..."
                    className="h-10 w-full rounded-xl border border-border-strong bg-bg px-3 text-sm font-normal text-ink"
                  />
                </label>

                {youtubeUrl.trim() && !previewId && (
                  <p className="text-xs font-medium text-danger">
                    Enter a valid <code>youtube.com</code> or <code>youtu.be</code> video link.
                  </p>
                )}

                {previewId && (
                  <div className="overflow-hidden rounded-2xl border border-border bg-black">
                    <div className="aspect-video w-full">
                      <iframe
                        src={buildYouTubeEmbedUrl(previewId)}
                        title="Suggested lecture preview"
                        allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        loading="lazy"
                        className="h-full w-full border-0"
                      />
                    </div>
                    <p className="bg-surface-muted px-3 py-1.5 text-[11px] font-medium text-ink-muted">
                      Preview loaded via youtube-nocookie.com — confirm this is the right lecture.
                    </p>
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block space-y-1 text-xs font-semibold text-ink">
                    <span>Lecture title *</span>
                    <input
                      type="text"
                      required
                      minLength={3}
                      maxLength={140}
                      disabled={isPending}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Ch 2 Full Revision Marathon"
                      className="h-10 w-full rounded-xl border border-border-strong bg-bg px-3 text-sm font-normal text-ink"
                    />
                  </label>
                  <label className="block space-y-1 text-xs font-semibold text-ink">
                    <span>Faculty / Channel name *</span>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={120}
                      disabled={isPending}
                      value={facultyName}
                      onChange={(e) => setFacultyName(e.target.value)}
                      placeholder="e.g. CS Somya Kataria / Inspire Academy"
                      className="h-10 w-full rounded-xl border border-border-strong bg-bg px-3 text-sm font-normal text-ink"
                    />
                  </label>
                </div>

                <label className="block space-y-1 text-xs font-semibold text-ink">
                  <span>Attempt / year tag (optional)</span>
                  <input
                    type="text"
                    maxLength={40}
                    disabled={isPending}
                    value={attemptTag}
                    onChange={(e) => setAttemptTag(e.target.value)}
                    placeholder="e.g. Dec 2026 / June 2027"
                    className="h-10 w-full rounded-xl border border-border-strong bg-bg px-3 text-sm font-normal text-ink"
                  />
                </label>

                <label className="block space-y-1 text-xs font-semibold text-ink">
                  <span>Why is this lecture good? (optional)</span>
                  <textarea
                    rows={2}
                    maxLength={400}
                    disabled={isPending}
                    value={reasonNote}
                    onChange={(e) => setReasonNote(e.target.value)}
                    placeholder="e.g. Covers all amendments and practical drafting points clearly in 2 hours."
                    className="w-full rounded-xl border border-border-strong bg-bg px-3 py-2 text-sm font-normal text-ink"
                  />
                </label>

                {error && (
                  <p
                    role="alert"
                    className="rounded-xl border border-border bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-ink"
                  >
                    {error}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-ink-muted">
                    Max 5 suggestions/day · duplicates blocked
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={handleClose}
                      className="h-9 rounded-xl border border-border-strong bg-surface px-4 text-xs font-semibold text-ink hover:bg-surface-muted cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isPending || !previewId}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                    >
                      {isPending && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      )}
                      Submit suggestion
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
