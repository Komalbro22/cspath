"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { AlertTriangle, CheckCircle2, Loader2, Save } from "lucide-react";
import { updateChapterSlugAction } from "@/lib/supabase/studyContentActions";
import { slugify } from "@/lib/validation";

export function ChapterSlugEditor({
  chapterId,
  paperId,
  courseSlug,
  paperSlug,
  initialTitle,
  initialSlug,
  initialEffortHours,
  initialWeightage,
  published,
}: {
  chapterId: string;
  paperId: string;
  courseSlug?: string;
  paperSlug?: string;
  initialTitle: string;
  initialSlug: string;
  initialEffortHours: number;
  initialWeightage: number;
  published: boolean;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(initialTitle);
  const [slug, setSlug] = useState(initialSlug);
  const [slugTouched, setSlugTouched] = useState(false);
  const [effortHours, setEffortHours] = useState(String(initialEffortHours));
  const [weightage, setWeightage] = useState(String(initialWeightage));
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const normalizedSlug = slugify(slug || title);
  const slugChanged = normalizedSlug !== initialSlug;

  const handleTitleChange = (val: string) => {
    setTitle(val);
    if (!slugTouched) {
      setSlug(slugify(val));
    }
  };

  const executeSave = () => {
    setError(null);
    setSuccess(null);
    setConfirmOpen(false);

    startTransition(async () => {
      const res = await updateChapterSlugAction({
        chapterId,
        paperId,
        title,
        slug: normalizedSlug,
        effortHours: Number(effortHours),
        weightage: Number(weightage),
      });

      if (res.error) {
        setError(res.error);
      } else {
        setSlug(res.slug ?? normalizedSlug);
        setSuccess(res.message ?? "Chapter details saved.");
        router.refresh();
      }
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (title.trim().length < 2) {
      setError("Chapter title is required.");
      return;
    }
    if (!normalizedSlug) {
      setError("Enter a valid slug using letters, numbers, and hyphens.");
      return;
    }

    if (published && slugChanged) {
      setConfirmOpen(true);
      return;
    }

    executeSave();
  };

  const previewUrl =
    courseSlug && paperSlug
      ? `/courses/${courseSlug}/${paperSlug}/${normalizedSlug || "..."}`
      : `.../${normalizedSlug || "..."}`;

  return (
    <section className="rounded-3xl border border-border bg-surface p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <h2 className="text-xl font-bold text-ink">Chapter details &amp; URL slug</h2>
          <p className="text-xs text-ink-muted">
            Slug is unique within this paper. Changing a published chapter&apos;s
            slug automatically saves a permanent (308) redirect from the old URL.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs font-semibold text-ink-muted">
            <span>Chapter title</span>
            <input
              type="text"
              required
              disabled={isPending}
              value={title}
              onChange={(e) => handleTitleChange(e.target.value)}
              className="h-10 w-full rounded-xl border border-border-strong bg-bg px-3 text-sm font-normal text-ink"
            />
          </label>
          <label className="space-y-1 text-xs font-semibold text-ink-muted">
            <span className="flex items-center justify-between gap-2">
              <span>URL slug</span>
              {slugTouched && (
                <button
                  type="button"
                  onClick={() => {
                    setSlugTouched(false);
                    setSlug(slugify(title));
                  }}
                  className="text-[11px] font-semibold text-primary-text hover:underline cursor-pointer"
                >
                  Auto-generate from title
                </button>
              )}
            </span>
            <input
              type="text"
              required
              disabled={isPending}
              value={slug}
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(e.target.value);
              }}
              onBlur={() => setSlug(slugify(slug || title))}
              placeholder="e.g. sources-of-law"
              className="h-10 w-full rounded-xl border border-border-strong bg-bg px-3 font-mono text-sm font-normal text-ink"
            />
          </label>
        </div>

        <p className="rounded-xl border border-border bg-bg px-3 py-2 text-xs text-ink-muted break-all">
          Public URL: <code className="text-ink">{previewUrl}</code>
        </p>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs font-semibold text-ink-muted">
            <span>Effort hours</span>
            <input
              type="number"
              step="0.5"
              min="0.5"
              max="200"
              required
              disabled={isPending}
              value={effortHours}
              onChange={(e) => setEffortHours(e.target.value)}
              className="h-10 w-full rounded-xl border border-border-strong bg-bg px-3 text-sm font-normal text-ink tabular-nums"
            />
          </label>
          <label className="space-y-1 text-xs font-semibold text-ink-muted">
            <span>Weightage (%)</span>
            <input
              type="number"
              step="1"
              min="0"
              max="100"
              required
              disabled={isPending}
              value={weightage}
              onChange={(e) => setWeightage(e.target.value)}
              className="h-10 w-full rounded-xl border border-border-strong bg-bg px-3 text-sm font-normal text-ink tabular-nums"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          {published && slugChanged ? (
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent-text">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              Will save a 308 redirect from &ldquo;{initialSlug}&rdquo; to &ldquo;{normalizedSlug}&rdquo;
            </p>
          ) : (
            <span />
          )}
          <button
            type="submit"
            disabled={isPending}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-60 cursor-pointer"
          >
            {isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="h-4 w-4" aria-hidden="true" />
            )}
            {isPending ? "Saving..." : "Save details"}
          </button>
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
      </form>

      {confirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="slug-change-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-md rounded-3xl border border-border bg-surface p-6 shadow-xl space-y-4">
            <div className="flex items-start gap-3">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="space-y-1">
                <h3 id="slug-change-title" className="text-lg font-bold text-ink">
                  Change published URL slug?
                </h3>
                <p className="text-sm leading-relaxed text-ink-muted">
                  This chapter is already published. Changing{" "}
                  <code className="text-ink">{initialSlug}</code> to{" "}
                  <code className="text-ink">{normalizedSlug}</code> will update
                  the canonical URL and save a permanent (308) redirect so old
                  links keep working.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="h-10 rounded-xl border border-border-strong bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-muted cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeSave}
                className="h-10 rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover cursor-pointer"
              >
                Change slug &amp; save redirect
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
