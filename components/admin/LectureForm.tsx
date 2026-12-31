"use client";

import { useState } from "react";
import { AdminActionForm } from "@/components/AdminActionForm";
import type { ActionResult } from "@/lib/supabase/adminActions";
import type { LectureRow } from "@/lib/supabase/types";
import {
  buildYouTubeEmbedUrl,
  formatSecondsToTimestamp,
  parseTimestampToSeconds,
  parseYouTubeId,
  parseYouTubeStartSeconds,
} from "@/lib/validation";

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
  const [startInput, setStartInput] = useState(
    existingLecture?.start_seconds
      ? formatSecondsToTimestamp(existingLecture.start_seconds)
      : ""
  );
  const [endInput, setEndInput] = useState(
    existingLecture?.end_seconds
      ? formatSecondsToTimestamp(existingLecture.end_seconds)
      : ""
  );
  const [durationInput, setDurationInput] = useState(
    existingLecture?.duration_minutes ? String(existingLecture.duration_minutes) : ""
  );

  const videoId = parseYouTubeId(urlInput);
  const parsedStart = startInput.trim() ? parseTimestampToSeconds(startInput) : null;
  const parsedEnd = endInput.trim() ? parseTimestampToSeconds(endInput) : null;

  const startValid = parsedStart === null || (!Number.isNaN(parsedStart) && parsedStart >= 0);
  const endValid = parsedEnd === null || (!Number.isNaN(parsedEnd) && parsedEnd > 0);
  const rangeValid =
    startValid &&
    endValid &&
    (parsedStart === null || parsedEnd === null || parsedEnd > parsedStart);

  const autoClipMinutes =
    rangeValid && parsedEnd !== null
      ? Math.max(1, Math.ceil((parsedEnd - (parsedStart ?? 0)) / 60))
      : null;

  const handleUrlChange = (nextUrl: string) => {
    setUrlInput(nextUrl);
    // Auto-fill Start time from &t= or ?start= when pasting a timestamped YouTube link.
    if (!startInput.trim()) {
      const autoStart = parseYouTubeStartSeconds(nextUrl);
      if (autoStart !== null && autoStart > 0) {
        setStartInput(formatSecondsToTimestamp(autoStart));
      }
    }
  };

  const handleTimeChange = (nextStart: string, nextEnd: string) => {
    setStartInput(nextStart);
    setEndInput(nextEnd);
    const s = nextStart.trim() ? parseTimestampToSeconds(nextStart) : null;
    const e = nextEnd.trim() ? parseTimestampToSeconds(nextEnd) : null;
    if (
      s !== null &&
      !Number.isNaN(s) &&
      e !== null &&
      !Number.isNaN(e) &&
      e > s
    ) {
      setDurationInput(String(Math.max(1, Math.ceil((e - s) / 60))));
    } else if (s === null && e !== null && !Number.isNaN(e) && e > 0) {
      setDurationInput(String(Math.max(1, Math.ceil(e / 60))));
    }
  };

  return (
    <AdminActionForm
      action={action}
      submitLabel={submitLabel}
      resetOnSuccess={resetOnSuccess}
      onSuccess={() => {
        if (resetOnSuccess) {
          setUrlInput("");
          setStartInput("");
          setEndInput("");
          setDurationInput("");
        }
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
          onChange={(e) => handleUrlChange(e.target.value)}
          placeholder="Paste YouTube URL (supports &t=...)"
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
          value={durationInput}
          onChange={(e) => setDurationInput(e.target.value)}
          placeholder={autoClipMinutes ? `Auto: ${autoClipMinutes} min` : "Auto-calculated (min)"}
          className="h-10 rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink"
        />
      </div>

      {/* Optional start / end clip timestamps for marathon videos */}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-xs font-semibold text-ink-muted">
          <span>Start time (optional — e.g. 3:44:18 or 45:30)</span>
          <input
            name="start_time"
            value={startInput}
            onChange={(e) => handleTimeChange(e.target.value, endInput)}
            placeholder="0:00 (or auto-filled from &t=...)"
            className="h-10 w-full rounded-xl border border-border-strong bg-bg px-3 text-sm font-normal text-ink"
          />
        </label>
        <label className="space-y-1 text-xs font-semibold text-ink-muted">
          <span>End time (optional — leave blank to play until video ends)</span>
          <input
            name="end_time"
            value={endInput}
            onChange={(e) => handleTimeChange(startInput, e.target.value)}
            placeholder="Leave blank for end of video"
            className="h-10 w-full rounded-xl border border-border-strong bg-bg px-3 text-sm font-normal text-ink"
          />
        </label>
      </div>

      {!rangeValid && (
        <p className="text-xs font-medium text-danger">
          {!startValid
            ? "Invalid start time format. Use H:MM:SS, MM:SS, 1h20m, or seconds."
            : !endValid
              ? "Invalid end time format. Use H:MM:SS, MM:SS, 1h20m, or seconds."
              : "End time must be after Start time."}
        </p>
      )}

      <p className="text-[11px] text-ink-muted">
        Leave Duration blank to auto-calculate from Start/End times — or, if End
        is blank, CS Path auto-detects the remaining video length from YouTube on
        save.
      </p>

      {/* Live YouTube preview */}
      {urlInput.trim().length > 0 && (
        <div className="rounded-2xl border border-border bg-bg p-3">
          {videoId ? (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="aspect-video w-full overflow-hidden rounded-xl border border-border bg-black sm:w-56 shrink-0">
                <iframe
                  src={buildYouTubeEmbedUrl(
                    videoId,
                    startValid ? parsedStart : null,
                    rangeValid ? parsedEnd : null
                  )}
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
                {(parsedStart && startValid) || (parsedEnd && endValid) ? (
                  <p className="text-primary-text font-medium tabular-nums">
                    Clip:{" "}
                    {parsedStart && startValid
                      ? formatSecondsToTimestamp(parsedStart)
                      : "0:00"}{" "}
                    →{" "}
                    {parsedEnd && endValid
                      ? formatSecondsToTimestamp(parsedEnd)
                      : "End of video"}
                    {autoClipMinutes ? ` (~${autoClipMinutes} min)` : ""}
                  </p>
                ) : null}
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
