"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { CheckCircle2, FileUp, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatBytes } from "@/lib/format";

const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10 MB

export function AdminPdfUploadForm({
  adminUserId,
  chapterId,
}: {
  adminUserId: string;
  chapterId: string;
}) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState("");
  const [source, setSource] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [publishNow, setPublishNow] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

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

    if (title.trim().length < 3) {
      setError("Title must be at least 3 characters.");
      return;
    }
    if (!file) {
      setError("Choose a PDF file (max 10 MB) first.");
      return;
    }

    setSubmitting(true);
    const supabase = createClient();
    const newPath = `${adminUserId}/${crypto.randomUUID()}.pdf`;
    let uploaded = false;

    try {
      const { error: uploadErr } = await supabase.storage
        .from("submission-files")
        .upload(newPath, file, {
          contentType: "application/pdf",
          upsert: false,
        });

      if (uploadErr) throw new Error(uploadErr.message);
      uploaded = true;

      const { error: rpcErr } = await supabase.rpc("admin_create_pdf_submission", {
        p_chapter_id: chapterId,
        p_title: title.trim(),
        p_file_path: newPath,
        p_original_filename: file.name,
        p_source_attribution: source.trim(),
        p_publish_immediately: publishNow,
      });

      if (rpcErr) {
        await supabase.storage
          .from("submission-files")
          .remove([newPath])
          .catch(() => undefined);
        throw new Error(rpcErr.message);
      }

      setSuccess(
        publishNow
          ? "PDF uploaded and published (served privately via signed download URLs)."
          : "PDF uploaded to pending queue."
      );
      setTitle("");
      setSource("");
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
      router.refresh();
    } catch (err) {
      if (uploaded && err instanceof Error && !err.message) {
        await supabase.storage
          .from("submission-files")
          .remove([newPath])
          .catch(() => undefined);
      }
      setError(
        err instanceof Error ? err.message : "Could not upload PDF."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <input
          type="text"
          required
          minLength={3}
          maxLength={140}
          disabled={submitting}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="PDF title (e.g. Drafting Quick Notes)"
          aria-label="PDF title"
          className="h-10 rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink placeholder:text-ink-muted"
        />
        <input
          type="text"
          maxLength={200}
          disabled={submitting}
          value={source}
          onChange={(e) => setSource(e.target.value)}
          placeholder="Source / credit (optional, e.g. CS Path)"
          aria-label="Source or credit"
          className="h-10 rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink placeholder:text-ink-muted"
        />
      </div>

      <div className="space-y-1.5">
        <input
          ref={fileRef}
          type="file"
          accept="application/pdf,.pdf"
          disabled={submitting}
          onChange={handleFileChange}
          aria-label="Choose PDF file"
          className="block w-full rounded-xl border border-border-strong bg-bg px-3 py-2 text-sm text-ink file:mr-3 file:rounded-lg file:border-0 file:bg-primary-soft file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-primary-text"
        />
        {file && (
          <p className="text-xs text-ink-muted">
            Selected: {file.name} ({formatBytes(file.size)})
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="inline-flex items-center gap-2 text-sm text-ink cursor-pointer">
          <input
            type="checkbox"
            disabled={submitting}
            checked={publishNow}
            onChange={(e) => setPublishNow(e.target.checked)}
            className="h-4 w-4 accent-primary"
          />
          Publish immediately (approve)
        </label>

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-60 cursor-pointer"
        >
          {submitting ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <FileUp className="h-4 w-4" aria-hidden="true" />
          )}
          {submitting ? "Uploading..." : "Upload PDF"}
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
  );
}
