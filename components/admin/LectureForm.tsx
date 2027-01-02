"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { AdminActionForm } from "@/components/AdminActionForm";
import {
  MAX_UPDATE_NOTES,
  UPDATE_NOTE_TYPES,
  UPDATE_NOTE_TYPE_META,
  parseStoredUpdateNotes,
  type FreshnessStatus,
  type LectureUpdateNote,
  type UpdateNoteType,
} from "@/lib/lectureNotes";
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
  const [freshness, setFreshness] = useState<FreshnessStatus>(
    existingLecture?.freshness_status ?? "unknown"
  );
  const [attemptLabel, setAttemptLabel] = useState(
    existingLecture?.attempt_label ?? ""
  );
  const [coverageNote, setCoverageNote] = useState(
    existingLecture?.coverage_note ?? ""
  );
  const [updateNotes, setUpdateNotes] = useState<LectureUpdateNote[]>(() =>
    parseStoredUpdateNotes(existingLecture?.update_notes)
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

  const addNoteRow = () => {
    if (updateNotes.length >= MAX_UPDATE_NOTES) return;
    setUpdateNotes((prev) => [
      ...prev,
      { type: "point_changed", title: "", detail: "" },
    ]);
  };

  const updateNoteField = (
    idx: number,
    field: keyof LectureUpdateNote,
    value: string
  ) => {
    setUpdateNotes((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        if (field === "type") {
          return { ...row, type: value as UpdateNoteType };
        }
        return { ...row, [field]: value };
      })
    );
  };

  const removeNoteRow = (idx: number) => {
    setUpdateNotes((prev) => prev.filter((_, i) => i !== idx));
  };

  // Strip completely blank newly added rows before serializing.
  const cleanedNotes = updateNotes
    .filter((n) => n.title.trim() || n.detail.trim())
    .map((n) => ({
      type: n.type,
      title: n.title.trim(),
      detail: n.detail.trim(),
      ...(n.effective_from?.trim() ? { effective_from: n.effective_from.trim() } : {}),
      ...(n.source_name?.trim() ? { source_name: n.source_name.trim() } : {}),
      ...(n.source_url?.trim() ? { source_url: n.source_url.trim() } : {}),
    }));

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
          setFreshness("unknown");
          setAttemptLabel("");
          setCoverageNote("");
          setUpdateNotes([]);
        }
      }}
    >
      <input type="hidden" name="chapter_id" value={chapterId} />
      {existingLecture && <input type="hidden" name="id" value={existingLecture.id} />}
      <input type="hidden" name="update_notes_json" value={JSON.stringify(cleanedNotes)} />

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

      {/* Freshness & Coverage metadata */}
      <div className="grid gap-3 rounded-2xl border border-border bg-bg p-3.5 sm:grid-cols-3">
        <label className="space-y-1 text-xs font-semibold text-ink-muted">
          <span>Freshness status</span>
          <select
            name="freshness_status"
            value={freshness}
            onChange={(e) => setFreshness(e.target.value as FreshnessStatus)}
            className="h-10 w-full rounded-xl border border-border-strong bg-surface px-3 text-sm font-normal text-ink"
          >
            <option value="unknown">Freshness not checked</option>
            <option value="latest">✓ Latest (fully updated)</option>
            <option value="mostly_latest">Mostly latest (minor changes)</option>
            <option value="outdated_points">⚠ Some points changed</option>
          </select>
        </label>
        <label className="space-y-1 text-xs font-semibold text-ink-muted">
          <span>Attempt label (optional)</span>
          <input
            name="attempt_label"
            value={attemptLabel}
            onChange={(e) => setAttemptLabel(e.target.value)}
            placeholder="e.g. Dec 2026, June 2027"
            maxLength={60}
            className="h-10 w-full rounded-xl border border-border-strong bg-surface px-3 text-sm font-normal text-ink"
          />
        </label>
        <label className="space-y-1 text-xs font-semibold text-ink-muted sm:col-span-3">
          <span>Coverage note (1 line — helps compare 2+ videos in the same chapter)</span>
          <input
            name="coverage_note"
            value={coverageNote}
            onChange={(e) => setCoverageNote(e.target.value)}
            placeholder="e.g. Short revision only — examples not covered"
            maxLength={240}
            className="h-10 w-full rounded-xl border border-border-strong bg-surface px-3 text-sm font-normal text-ink"
          />
        </label>
      </div>

      {/* Repeatable Update Notes editor */}
      <div className="space-y-3 rounded-2xl border border-border bg-bg p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold text-ink">
              Update notes &amp; missing points ({updateNotes.length}/{MAX_UPDATE_NOTES})
            </p>
            <p className="text-[11px] text-ink-muted">
              Flag provisions added/removed, amendments, or topics not covered in this recording.
            </p>
          </div>
          <button
            type="button"
            onClick={addNoteRow}
            disabled={updateNotes.length >= MAX_UPDATE_NOTES}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-border-strong bg-surface px-2.5 text-xs font-semibold text-ink hover:bg-surface-muted disabled:opacity-50 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add update note
          </button>
        </div>

        {updateNotes.length > 0 && (
          <div className="space-y-3">
            {updateNotes.map((note, idx) => (
              <div
                key={idx}
                className="space-y-2 rounded-xl border border-border bg-surface p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <select
                    aria-label={`Update note ${idx + 1} type`}
                    value={note.type}
                    onChange={(e) => updateNoteField(idx, "type", e.target.value)}
                    className="h-9 rounded-lg border border-border-strong bg-bg px-2.5 text-xs text-ink"
                  >
                    {UPDATE_NOTE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {UPDATE_NOTE_TYPE_META[t].icon} {UPDATE_NOTE_TYPE_META[t].shortLabel}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => removeNoteRow(idx)}
                    className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-danger hover:bg-danger-soft cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Remove
                  </button>
                </div>

                <input
                  value={note.title}
                  onChange={(e) => updateNoteField(idx, "title", e.target.value)}
                  placeholder="Short heading (e.g. Limit increased under Rule 4)"
                  maxLength={160}
                  className="h-9 w-full rounded-lg border border-border-strong bg-bg px-3 text-xs text-ink"
                />
                <textarea
                  value={note.detail}
                  onChange={(e) => updateNoteField(idx, "detail", e.target.value)}
                  placeholder="What changed / missing (old vs new where helpful)"
                  maxLength={1000}
                  rows={2}
                  className="w-full rounded-lg border border-border-strong bg-bg px-3 py-2 text-xs text-ink"
                />
                <div className="grid gap-2 sm:grid-cols-3">
                  <input
                    value={note.effective_from ?? ""}
                    onChange={(e) => updateNoteField(idx, "effective_from", e.target.value)}
                    placeholder="Effective from (optional)"
                    maxLength={100}
                    className="h-9 rounded-lg border border-border-strong bg-bg px-2.5 text-xs text-ink"
                  />
                  <input
                    value={note.source_name ?? ""}
                    onChange={(e) => updateNoteField(idx, "source_name", e.target.value)}
                    placeholder="Source name (optional)"
                    maxLength={140}
                    className="h-9 rounded-lg border border-border-strong bg-bg px-2.5 text-xs text-ink"
                  />
                  <input
                    value={note.source_url ?? ""}
                    onChange={(e) => updateNoteField(idx, "source_url", e.target.value)}
                    placeholder="https://official-source (optional)"
                    className="h-9 rounded-lg border border-border-strong bg-bg px-2.5 text-xs text-ink"
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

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
