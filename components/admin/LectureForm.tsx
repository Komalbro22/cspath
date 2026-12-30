"use client";

import { useState } from "react";
import { AdminActionForm } from "@/components/AdminActionForm";
import type { ActionResult } from "@/lib/supabase/adminActions";
import type { LectureRow } from "@/lib/supabase/types";
import { parseYouTubeId } from "@/lib/validation";

export function LectureForm({
  chapterId,
  action,
  submitLabel,
  existingLecture,
  resetOnSuccess = false,
}: {
  chapterId: string;
  action: (formData: FormData) => Promise<ActionResult>;
  submitLabel: string;
  existingLecture?: LectureRow;
  resetOnSuccess?: boolean;
}) {
  const [urlInput, setUrlInput] = useState(existingLecture?.youtube_id ?? "");
  const videoId = parseYouTubeId(urlInput);

  return (
    <AdminActionForm
      action={action}
      submitLabel={submitLabel}
      resetOnSuccess={resetOnSuccess}
      onSuccess={() => {
        if (resetOnSuccess) setUrlInput("");
      }}
    >
      <input type="hidden" name="chapter_id" value={chapterId} />
      {existingLecture && <input type="hidden" name="id" value={existingLecture.id} />}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <input
          name="title"
          required
          defaultValue={existingLecture?.title ?? ""}
          placeholder="Lecture title"
          className="h-10 rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink"
        />
        <input
          name="youtube_id"
          required
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          placeholder="Paste any YouTube URL or ID"
          className="h-10 rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink"
        />
        <input
          name="faculty"
          defaultValue={existingLecture?.faculty ?? ""}
          placeholder="Faculty / channel (permitted)"
          className="h-10 rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink"
        />
        <input
          name="duration_minutes"
          type="number"
          min={1}
          defaultValue={existingLecture?.duration_minutes ?? ""}
          placeholder="Duration (min)"
          className="h-10 rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink"
        />
      </div>

      {/* Live YouTube preview */}
      {urlInput.trim().length > 0 && (
        <div className="rounded-2xl border border-border bg-bg p-3">
          {videoId ? (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="aspect-video w-full overflow-hidden rounded-xl border border-border bg-black sm:w-56 shrink-0">
                <iframe
                  src={`https://www.youtube-nocookie.com/embed/${videoId}`}
                  title="YouTube video preview"
                  className="h-full w-full"
                  allow="accelerometer; encrypted-media; picture-in-picture"
                  allowFullScreen
                  loading="lazy"
                />
              </div>
              <div className="text-xs text-ink-muted space-y-1">
                <p className="font-semibold text-success-text">
                  Valid YouTube video detected
                </p>
                <p>
                  Video ID: <code className="text-ink">{videoId}</code>
                </p>
                <p>Confirm the channel has given written embed permission.</p>
              </div>
            </div>
          ) : (
            <p className="text-xs font-medium text-danger">
              Could not recognize a YouTube video ID from that URL. Paste a
              youtube.com/watch?v=..., youtu.be/..., shorts/..., or 11-char ID.
            </p>
          )}
        </div>
      )}

      {!existingLecture && (
        <label className="inline-flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" name="published" className="h-4 w-4 accent-primary" />
          Publish immediately
        </label>
      )}
    </AdminActionForm>
  );
}
