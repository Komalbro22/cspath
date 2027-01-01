"use client";

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  FileUp,
  Link2,
  Loader2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatISTDateTime } from "@/lib/date";
import type { SubmissionStatus } from "@/lib/supabase/types";

export interface ChapterOption {
  id: string;
  title: string;
  paper_id: string;
  paper_code: string;
  paper_title: string;
  course_id: string;
  course_name: string;
}

export interface MySubmissionItem {
  id: string;
  kind: "pdf" | "link" | "lecture";
  title: string;
  chapter_title: string;
  paper_code: string;
  course_name: string;
  source_url: string | null;
  original_filename: string | null;
  file_size_bytes: number | null;
  status: SubmissionStatus;
  rejection_reason: string | null;
  created_at: string;
}

const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10 MB

const STATUS_STYLE: Record<SubmissionStatus, { label: string; className: string }> = {
  pending: {
    label: "Pending review",
    className: "bg-accent-soft text-accent-text",
  },
  approved: {
    label: "Approved",
    className: "bg-success-soft text-success-text",
  },
  rejected: {
    label: "Rejected",
    className: "bg-danger-soft text-danger",
  },
  hidden: {
    label: "Hidden under review",
    className: "bg-danger-soft text-danger",
  },
};

function formatBytes(bytes: number | null): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ContributeClient({
  userId,
  isBlocked,
  chapters,
  initialChapterId,
  submissions,
  pendingCount,
}: {
  userId: string;
  isBlocked: boolean;
  chapters: ChapterOption[];
  initialChapterId?: string;
  submissions: MySubmissionItem[];
  pendingCount: number;
}) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const defaultChapter =
    chapters.find((c) => c.id === initialChapterId) ?? chapters[0] ?? null;

  const courses = useMemo(() => {
    const map = new Map<string, string>();
    for (const ch of chapters) map.set(ch.course_id, ch.course_name);
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [chapters]);

  const [courseId, setCourseId] = useState(defaultChapter?.course_id ?? "");
  const papers = useMemo(() => {
    const map = new Map<string, { id: string; label: string }>();
    for (const ch of chapters) {
      if (ch.course_id === courseId) {
        map.set(ch.paper_id, {
          id: ch.paper_id,
          label: `Paper ${ch.paper_code}: ${ch.paper_title}`,
        });
      }
    }
    return Array.from(map.values());
  }, [chapters, courseId]);

  const [paperId, setPaperId] = useState(defaultChapter?.paper_id ?? "");
  const filteredChapters = useMemo(
    () => chapters.filter((ch) => ch.paper_id === paperId),
    [chapters, paperId]
  );

  const [chapterId, setChapterId] = useState(defaultChapter?.id ?? "");
  const [kind, setKind] = useState<"pdf" | "link">("pdf");
  const [title, setTitle] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [ownershipConfirmed, setOwnershipConfirmed] = useState(true);
  const [sourceAttribution, setSourceAttribution] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const atLimit = pendingCount >= 5;
  const disabled = isBlocked || atLimit || chapters.length === 0 || submitting;

  const handleCourseChange = (nextCourseId: string) => {
    setCourseId(nextCourseId);
    const firstPaper = chapters.find((c) => c.course_id === nextCourseId);
    setPaperId(firstPaper?.paper_id ?? "");
    setChapterId(firstPaper?.id ?? "");
  };

  const handlePaperChange = (nextPaperId: string) => {
    setPaperId(nextPaperId);
    const firstCh = chapters.find((c) => c.paper_id === nextPaperId);
    setChapterId(firstCh?.id ?? "");
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const picked = e.target.files?.[0] ?? null;
    if (!picked) {
      setFile(null);
      return;
    }
    if (picked.type !== "application/pdf" && !picked.name.toLowerCase().endsWith(".pdf")) {
      setError("Only PDF files are allowed.");
      e.target.value = "";
      setFile(null);
      return;
    }
    if (picked.size > MAX_PDF_BYTES) {
      setError("PDF file must be 10 MB or smaller.");
      e.target.value = "";
      setFile(null);
      return;
    }
    setFile(picked);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!chapterId) {
      setError("Please select a chapter.");
      return;
    }
    if (title.trim().length < 3) {
      setError("Title must be at least 3 characters.");
      return;
    }
    if (!ownershipConfirmed && sourceAttribution.trim().length < 3) {
      setError("Confirm this is your own work or enter the original source.");
      return;
    }
    if (kind === "pdf" && !file) {
      setError("Please choose a PDF file (max 10 MB).");
      return;
    }
    if (kind === "link" && !/^https?:\/\//i.test(sourceUrl.trim())) {
      setError("Please enter a valid http:// or https:// link.");
      return;
    }

    setSubmitting(true);
    const supabase = createClient();
    let uploadedPath: string | null = null;

    try {
      if (kind === "pdf" && file) {
        // Generate a brand-new UUID path every time — never reuse a path!
        const newPath = `${userId}/${crypto.randomUUID()}.pdf`;
        const { error: uploadErr } = await supabase.storage
          .from("submission-files")
          .upload(newPath, file, {
            contentType: "application/pdf",
            upsert: false,
          });

        if (uploadErr) {
          throw new Error(uploadErr.message);
        }
        uploadedPath = newPath;
      }

      const { error: rpcErr } = await supabase.rpc("create_submission", {
        p_chapter_id: chapterId,
        p_kind: kind,
        p_title: title.trim(),
        p_source_url: kind === "link" ? sourceUrl.trim() : null,
        p_file_path: kind === "pdf" ? uploadedPath : null,
        p_original_filename: kind === "pdf" && file ? file.name : null,
        p_ownership_confirmed: ownershipConfirmed,
        p_source_attribution: sourceAttribution.trim(),
      });

      if (rpcErr) {
        // Immediately clean up orphan upload if creating the submission row failed.
        if (uploadedPath) {
          await supabase.storage
            .from("submission-files")
            .remove([uploadedPath])
            .catch(() => undefined);
        }
        throw new Error(rpcErr.message);
      }

      setSuccess("Submitted! An admin will review your note before publishing it.");
      setTitle("");
      setSourceUrl("");
      setFile(null);
      setSourceAttribution("");
      if (fileInputRef.current) fileInputRef.current.value = "";
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not submit your note."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-10">
      {/* Submission form */}
      <section className="rounded-3xl border border-border bg-surface p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold text-ink">Submit a note</h2>
            <p className="text-sm text-ink-muted">
              Uploaded PDFs stay in a private bucket until an admin approves them.
            </p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold tabular-nums ${
              atLimit
                ? "bg-danger-soft text-danger"
                : "bg-primary-soft text-primary-text"
            }`}
          >
            {pendingCount} / 5 pending
          </span>
        </div>

        {isBlocked && (
          <div role="alert" className="rounded-xl border border-border bg-danger-soft p-3.5 text-sm text-ink">
            Your account is currently suspended and cannot submit new notes.
          </div>
        )}

        {!isBlocked && atLimit && (
          <div role="alert" className="rounded-xl border border-border bg-accent-soft p-3.5 text-sm text-ink">
            You already have 5 pending submissions. Wait until an admin reviews
            at least one before uploading more.
          </div>
        )}

        {chapters.length === 0 ? (
          <div className="rounded-2xl border border-border bg-surface-muted p-6 text-sm text-ink-muted">
            No chapters are published yet. You can submit notes once chapters are
            live.
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <label htmlFor="sub-course" className="block text-xs font-semibold text-ink">
                  Course
                </label>
                <select
                  id="sub-course"
                  disabled={disabled}
                  value={courseId}
                  onChange={(e) => handleCourseChange(e.target.value)}
                  className="h-10 w-full rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink"
                >
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="sub-paper" className="block text-xs font-semibold text-ink">
                  Paper
                </label>
                <select
                  id="sub-paper"
                  disabled={disabled}
                  value={paperId}
                  onChange={(e) => handlePaperChange(e.target.value)}
                  className="h-10 w-full rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink"
                >
                  {papers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="sub-chapter" className="block text-xs font-semibold text-ink">
                  Chapter
                </label>
                <select
                  id="sub-chapter"
                  disabled={disabled}
                  value={chapterId}
                  onChange={(e) => setChapterId(e.target.value)}
                  className="h-10 w-full rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink"
                >
                  {filteredChapters.map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      {ch.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="sub-title" className="block text-xs font-semibold text-ink">
                Note title
              </label>
              <input
                id="sub-title"
                type="text"
                required
                minLength={3}
                maxLength={140}
                disabled={disabled}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Board Meetings quick revision chart"
                className="h-10 w-full rounded-xl border border-border-strong bg-bg px-3.5 text-sm text-ink placeholder:text-ink-muted"
              />
            </div>

            {/* Type switcher */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={disabled}
                onClick={() => setKind("pdf")}
                className={`inline-flex h-10 items-center gap-2 rounded-xl border px-4 text-sm font-semibold cursor-pointer ${
                  kind === "pdf"
                    ? "border-primary bg-primary-soft text-primary-text"
                    : "border-border bg-bg text-ink-muted hover:text-ink"
                }`}
              >
                <FileUp className="h-4 w-4" aria-hidden="true" />
                Upload PDF (max 10 MB)
              </button>
              <button
                type="button"
                disabled={disabled}
                onClick={() => setKind("link")}
                className={`inline-flex h-10 items-center gap-2 rounded-xl border px-4 text-sm font-semibold cursor-pointer ${
                  kind === "link"
                    ? "border-primary bg-primary-soft text-primary-text"
                    : "border-border bg-bg text-ink-muted hover:text-ink"
                }`}
              >
                <Link2 className="h-4 w-4" aria-hidden="true" />
                Paste link
              </button>
            </div>

            {kind === "pdf" ? (
              <div className="space-y-1.5">
                <label htmlFor="sub-file" className="block text-xs font-semibold text-ink">
                  PDF file (max 10 MB)
                </label>
                <input
                  ref={fileInputRef}
                  id="sub-file"
                  type="file"
                  accept="application/pdf,.pdf"
                  disabled={disabled}
                  onChange={handleFileChange}
                  className="block w-full rounded-xl border border-border-strong bg-bg px-3 py-2 text-sm text-ink file:mr-3 file:rounded-lg file:border-0 file:bg-primary-soft file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-primary-text"
                />
                {file && (
                  <p className="text-xs text-ink-muted">
                    Selected: {file.name} ({formatBytes(file.size)})
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-1.5">
                <label htmlFor="sub-url" className="block text-xs font-semibold text-ink">
                  External URL (http:// or https://)
                </label>
                <input
                  id="sub-url"
                  type="url"
                  disabled={disabled}
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                  placeholder="https://drive.google.com/..."
                  className="h-10 w-full rounded-xl border border-border-strong bg-bg px-3.5 text-sm text-ink placeholder:text-ink-muted"
                />
              </div>
            )}

            {/* Attribution */}
            <div className="space-y-3 rounded-2xl border border-border bg-bg p-4">
              <label className="flex items-start gap-2.5 text-sm text-ink cursor-pointer">
                <input
                  type="checkbox"
                  disabled={disabled}
                  checked={ownershipConfirmed}
                  onChange={(e) => setOwnershipConfirmed(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-border-strong"
                />
                <span>
                  I confirm this is my own work (handwritten/typed notes I created
                  and have permission to share).
                </span>
              </label>

              <div className="space-y-1">
                <label
                  htmlFor="sub-source"
                  className="block text-xs font-semibold text-ink-muted"
                >
                  Original source{" "}
                  {ownershipConfirmed ? "(optional)" : "(required if not your own work)"}
                </label>
                <input
                  id="sub-source"
                  type="text"
                  maxLength={200}
                  disabled={disabled}
                  required={!ownershipConfirmed}
                  value={sourceAttribution}
                  onChange={(e) => setSourceAttribution(e.target.value)}
                  placeholder="e.g. Official ICSI module / author name & link"
                  className="h-10 w-full rounded-xl border border-border-strong bg-surface px-3.5 text-sm text-ink placeholder:text-ink-muted"
                />
              </div>
            </div>

            {error && (
              <div role="alert" className="rounded-xl border border-border bg-danger-soft px-4 py-3 text-sm text-ink">
                {error}
              </div>
            )}

            {success && (
              <div role="status" className="flex items-center gap-2 rounded-xl border border-border bg-success-soft px-4 py-3 text-sm text-success-text">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                {success}
              </div>
            )}

            <button
              type="submit"
              disabled={disabled}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-6 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-50 cursor-pointer"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {submitting ? "Submitting..." : "Submit for review"}
            </button>
          </form>
        )}
      </section>

      {/* Own submission history */}
      <section className="overflow-hidden rounded-3xl border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border bg-surface-muted/60 px-6 py-4">
          <h2 className="text-lg font-bold text-ink">Your submissions</h2>
          <span className="text-xs font-semibold text-ink-muted tabular-nums">
            {submissions.length} total
          </span>
        </div>

        {submissions.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-ink-muted">
            You have not submitted any notes yet.
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {submissions.map((sub) => {
              const st = STATUS_STYLE[sub.status] ?? STATUS_STYLE.pending;
              return (
                <li key={sub.id} className="space-y-1.5 px-6 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-xs font-semibold text-ink-muted">
                        {sub.course_name} · Paper {sub.paper_code} · {sub.chapter_title}
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-ink">{sub.title}</p>
                        {sub.kind === "pdf" ? (
                          <a
                            href={`/api/submissions/${sub.id}/file`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-primary-text hover:underline"
                          >
                            PDF {formatBytes(sub.file_size_bytes)}
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        ) : (
                          sub.source_url && (
                            <a
                              href={sub.source_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-semibold text-primary-text hover:underline"
                            >
                              Open link
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </a>
                          )
                        )}
                      </div>
                    </div>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${st.className}`}>
                      {st.label}
                    </span>
                  </div>
                  <p className="text-xs text-ink-muted">
                    Submitted {formatISTDateTime(sub.created_at)}
                  </p>
                  {sub.rejection_reason && (
                    <p className="rounded-lg bg-danger-soft px-3 py-1.5 text-xs text-ink">
                      <strong>Reason:</strong> {sub.rejection_reason}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
