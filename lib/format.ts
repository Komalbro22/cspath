export const STORAGE_WARN_BYTES = 800 * 1024 * 1024; // 800 MB (MiB)
export const STORAGE_LIMIT_BYTES = 1024 * 1024 * 1024; // 1 GB (1024 MiB)

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) {
    const kb = bytes / 1024;
    return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  }
  const mb = bytes / (1024 * 1024);
  if (mb < 1024) {
    return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
  }
  return `${(mb / 1024).toFixed(2)} GB`;
}

function sanitizeAsciiStem(input: string | null | undefined): string {
  if (!input) return "";
  return input
    // Strip trailing .pdf extension (case-insensitive) before sanitizing.
    .replace(/\.pdf$/i, "")
    // Decompose accents (e.g. é -> e) where possible.
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    // Keep safe ASCII filename characters only (works cleanly in HTTP Content-Disposition on Android/iOS/desktop).
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72)
    .replace(/-+$/g, "");
}

/**
 * Produces a guaranteed non-empty, ASCII-safe, readable PDF filename.
 * Pure non-Latin titles (e.g. Hindi) or punctuation-only titles fall back to
 * the sanitized original filename stem, and finally to `cs-path-notes-<shortId>.pdf`.
 */
export function buildSafePdfFilename(
  title: string | null | undefined,
  originalFilename: string | null | undefined,
  fallbackId: string
): string {
  const fromTitle = sanitizeAsciiStem(title);
  if (fromTitle.length >= 2) {
    return `${fromTitle}.pdf`;
  }

  const fromOriginal = sanitizeAsciiStem(originalFilename);
  if (fromOriginal.length >= 2 && fromOriginal.toLowerCase() !== "document") {
    return `${fromOriginal}.pdf`;
  }

  const shortId = sanitizeAsciiStem(fallbackId).slice(0, 8) || "file";
  return `cs-path-notes-${shortId}.pdf`;
}

export type StorageUsagePayload = {
  total_bytes: number;
  total_files: number;
  linked_bytes: number;
  linked_files: number;
  orphan_bytes: number;
  orphan_files: number;
  buckets: {
    bucket_id: string;
    bytes: number;
    files: number;
  }[];
};
