export const FRESHNESS_STATUSES = [
  "latest",
  "mostly_latest",
  "outdated_points",
  "unknown",
] as const;

export type FreshnessStatus = (typeof FRESHNESS_STATUSES)[number];

export const UPDATE_NOTE_TYPES = [
  "provision_added",
  "provision_removed",
  "point_changed",
  "not_covered",
  "caution",
] as const;

export type UpdateNoteType = (typeof UPDATE_NOTE_TYPES)[number];

export const MAX_UPDATE_NOTES = 20;

export interface LectureUpdateNote {
  type: UpdateNoteType;
  title: string;
  detail: string;
  effective_from?: string;
  source_name?: string;
  source_url?: string;
}

const FRESHNESS_SET: ReadonlySet<string> = new Set(FRESHNESS_STATUSES);
const NOTE_TYPE_SET: ReadonlySet<string> = new Set(UPDATE_NOTE_TYPES);

export function isFreshnessStatus(value: unknown): value is FreshnessStatus {
  return typeof value === "string" && FRESHNESS_SET.has(value);
}

export function isUpdateNoteType(value: unknown): value is UpdateNoteType {
  return typeof value === "string" && NOTE_TYPE_SET.has(value);
}

export function isHttpsUrl(value: string): boolean {
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function normalizeCoverageNote(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, 240);
}

export function normalizeAttemptLabel(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const clean = value.replace(/\s+/g, " ").trim().slice(0, 60);
  return clean || null;
}

export function validateSingleUpdateNote(
  raw: unknown,
  prefix = ""
): { ok: true; note: LectureUpdateNote } | { ok: false; errors: Record<string, string> } {
  const key = (field: string) => (prefix ? `${prefix}.${field}` : field);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {
      ok: false,
      errors: { [prefix || "note"]: "Update note must be an object." },
    };
  }

  const obj = raw as Record<string, unknown>;
  const errors: Record<string, string> = {};

  const typeRaw = typeof obj.type === "string" ? obj.type.trim() : "";
  if (!isUpdateNoteType(typeRaw)) {
    errors[key("type")] = `Must be one of: ${UPDATE_NOTE_TYPES.join(", ")}.`;
  }

  const title = typeof obj.title === "string" ? obj.title.trim() : "";
  if (title.length < 2 || title.length > 160) {
    errors[key("title")] = "Title is required (2–160 characters).";
  }

  const detail = typeof obj.detail === "string" ? obj.detail.trim() : "";
  if (detail.length < 2 || detail.length > 1000) {
    errors[key("detail")] = "Detail is required (2–1000 characters).";
  }

  const effectiveFrom =
    typeof obj.effective_from === "string" ? obj.effective_from.trim().slice(0, 100) : "";
  const sourceName =
    typeof obj.source_name === "string" ? obj.source_name.trim().slice(0, 140) : "";
  const sourceUrl =
    typeof obj.source_url === "string" ? obj.source_url.trim() : "";

  if (sourceUrl && !isHttpsUrl(sourceUrl)) {
    errors[key("source_url")] = "Source URL must start with https://";
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  const note: LectureUpdateNote = {
    type: typeRaw as UpdateNoteType,
    title,
    detail,
    ...(effectiveFrom ? { effective_from: effectiveFrom } : {}),
    ...(sourceName ? { source_name: sourceName } : {}),
    ...(sourceUrl ? { source_url: sourceUrl } : {}),
  };

  return { ok: true, note };
}

export function validateUpdateNotesArray(
  raw: unknown
): { ok: true; notes: LectureUpdateNote[] } | { ok: false; errors: Record<string, string> } {
  if (!Array.isArray(raw)) {
    return { ok: false, errors: { update_notes: "Must be an array of update note objects." } };
  }
  if (raw.length > MAX_UPDATE_NOTES) {
    return {
      ok: false,
      errors: { update_notes: `Maximum ${MAX_UPDATE_NOTES} update notes allowed per lecture.` },
    };
  }

  const notes: LectureUpdateNote[] = [];
  const errors: Record<string, string> = {};

  raw.forEach((item, index) => {
    const res = validateSingleUpdateNote(item, `update_notes[${index}]`);
    if (res.ok) {
      notes.push(res.note);
    } else {
      Object.assign(errors, res.errors);
    }
  });

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }
  return { ok: true, notes };
}

/**
 * Safely parses stored jsonb update_notes for UI display (never throws on malformed DB rows).
 */
export function parseStoredUpdateNotes(raw: unknown): LectureUpdateNote[] {
  if (!Array.isArray(raw)) return [];
  const out: LectureUpdateNote[] = [];
  for (const item of raw) {
    const res = validateSingleUpdateNote(item);
    if (res.ok) out.push(res.note);
    if (out.length >= MAX_UPDATE_NOTES) break;
  }
  return out;
}

export function getFreshnessBadgeMeta(
  status: string | null | undefined,
  attemptLabel?: string | null
): {
  status: FreshnessStatus;
  label: string;
  className: string;
} {
  const normalized: FreshnessStatus = isFreshnessStatus(status) ? status : "unknown";
  const attempt = attemptLabel?.trim();

  switch (normalized) {
    case "latest":
      return {
        status,
        label: attempt ? `✓ Latest — ${attempt}` : "✓ Latest",
        className:
          "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-200",
      } as { status: FreshnessStatus; label: string; className: string };
    case "mostly_latest":
      return {
        status: "mostly_latest",
        label: attempt
          ? `Mostly latest (${attempt}) — read update notes`
          : "Mostly latest — read update notes",
        className:
          "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-200",
      };
    case "outdated_points":
      return {
        status: "outdated_points",
        label: "⚠ Some points changed — read update notes before watching",
        className:
          "border-red-200 bg-red-50 text-red-800 dark:border-red-800/70 dark:bg-red-950/60 dark:text-red-200",
      };
    default:
      return {
        status: "unknown",
        label: "Freshness not checked",
        className:
          "border-border bg-surface-muted text-ink-muted",
      };
  }
}

export const UPDATE_NOTE_TYPE_META: Record<
  UpdateNoteType,
  { icon: string; label: string; shortLabel: string; className: string }
> = {
  provision_added: {
    icon: "➕",
    label: "New provision added after this video",
    shortLabel: "Provision added",
    className:
      "border-emerald-200 bg-emerald-50/70 text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-200",
  },
  provision_removed: {
    icon: "➖",
    label: "Provision removed — do not write this in exam",
    shortLabel: "Provision removed",
    className:
      "border-red-200 bg-red-50/70 text-red-900 dark:border-red-800/70 dark:bg-red-950/40 dark:text-red-200",
  },
  point_changed: {
    icon: "🔄",
    label: "Point changed / amended",
    shortLabel: "Point changed",
    className:
      "border-amber-200 bg-amber-50/70 text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200",
  },
  not_covered: {
    icon: "📌",
    label: "Not covered in this video",
    shortLabel: "Not covered",
    className:
      "border-sky-200 bg-sky-50/70 text-sky-900 dark:border-sky-800/70 dark:bg-sky-950/40 dark:text-sky-200",
  },
  caution: {
    icon: "⚠️",
    label: "Caution",
    shortLabel: "Caution",
    className:
      "border-orange-200 bg-orange-50/70 text-orange-900 dark:border-orange-800/70 dark:bg-orange-950/40 dark:text-orange-200",
  },
};
