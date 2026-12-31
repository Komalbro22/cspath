"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  HelpCircle,
  Loader2,
  Save,
} from "lucide-react";
import {
  ConfirmDeleteButton,
  MoveOrderButton,
  PublishSwitch,
} from "./AdminPrimitives";
import { swapOrderAction } from "@/lib/supabase/adminActions";
import {
  deleteQuestionAction,
  previewSanitizedHtmlAction,
  saveQuestionAction,
  toggleQuestionPublishedAction,
} from "@/lib/supabase/studyContentActions";
import type { ChapterQuestionRow } from "@/lib/supabase/types";

function QuestionForm({
  chapterId,
  existing,
  onDone,
}: {
  chapterId: string;
  existing?: ChapterQuestionRow;
  onDone?: () => void;
}) {
  const router = useRouter();
  const [questionHtml, setQuestionHtml] = useState(existing?.question_html ?? "");
  const [answerHtml, setAnswerHtml] = useState(existing?.answer_html ?? "");
  const [source, setSource] = useState(existing?.source ?? "");
  const [attempt, setAttempt] = useState(existing?.attempt ?? "");
  const [published, setPublished] = useState(existing?.published ?? false);
  const [preview, setPreview] = useState<{ q: string; a: string } | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handlePreview = async () => {
    setError(null);
    setPreviewing(true);
    try {
      const [qRes, aRes] = await Promise.all([
        previewSanitizedHtmlAction(questionHtml),
        previewSanitizedHtmlAction(answerHtml),
      ]);
      if (qRes.error || aRes.error) {
        setError(qRes.error || aRes.error || "Preview failed.");
      } else {
        setPreview({ q: qRes.html ?? "", a: aRes.html ?? "" });
      }
    } finally {
      setPreviewing(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    startTransition(async () => {
      const res = await saveQuestionAction({
        id: existing?.id,
        chapterId,
        questionHtml,
        answerHtml,
        source,
        attempt,
        published,
      });

      if (res.error) {
        setError(res.error);
      } else {
        setSuccess(res.message ?? "Saved.");
        if (!existing) {
          setQuestionHtml("");
          setAnswerHtml("");
          setSource("");
          setAttempt("");
          setPreview(null);
        }
        onDone?.();
        router.refresh();
      }
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <input
          type="text"
          maxLength={120}
          disabled={isPending}
          value={source}
          onChange={(e) => setSource(e.target.value)}
          placeholder="Source (e.g. ICSI Past Paper, RTP)"
          className="h-10 rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink"
        />
        <input
          type="text"
          maxLength={60}
          disabled={isPending}
          value={attempt}
          onChange={(e) => setAttempt(e.target.value)}
          placeholder="Attempt (e.g. Dec 2025)"
          className="h-10 rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink"
        />
      </div>

      <label className="block space-y-1 text-xs font-semibold text-ink-muted">
        <span>Question HTML</span>
        <textarea
          rows={3}
          required
          disabled={isPending}
          value={questionHtml}
          onChange={(e) => setQuestionHtml(e.target.value)}
          placeholder="<p>Explain the doctrine of ultra vires...</p>"
          className="w-full rounded-xl border border-border-strong bg-bg p-3 font-mono text-xs font-normal text-ink"
        />
      </label>

      <label className="block space-y-1 text-xs font-semibold text-ink-muted">
        <span>Answer HTML (hidden until student clicks)</span>
        <textarea
          rows={5}
          required
          disabled={isPending}
          value={answerHtml}
          onChange={(e) => setAnswerHtml(e.target.value)}
          placeholder="<p>Model answer...</p>"
          className="w-full rounded-xl border border-border-strong bg-bg p-3 font-mono text-xs font-normal text-ink"
        />
      </label>

      {preview && (
        <div className="rounded-2xl border border-border bg-bg p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-border pb-2">
            <p className="text-xs font-bold uppercase tracking-wider text-primary-text">
              Sanitized preview
            </p>
            <button
              type="button"
              onClick={() => setPreview(null)}
              className="text-xs font-semibold text-ink-muted hover:text-ink cursor-pointer"
            >
              Hide
            </button>
          </div>
          <div
            className="cs-study-note text-sm"
            dangerouslySetInnerHTML={{ __html: preview.q }}
          />
          <div className="border-t border-border pt-3">
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              Answer
            </p>
            <div
              className="cs-study-note text-sm"
              dangerouslySetInnerHTML={{ __html: preview.a }}
            />
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="inline-flex items-center gap-2 text-sm text-ink cursor-pointer">
          <input
            type="checkbox"
            disabled={isPending}
            checked={published}
            onChange={(e) => setPublished(e.target.checked)}
            className="h-4 w-4 accent-primary"
          />
          {existing ? "Published" : "Publish immediately"}
        </label>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={previewing}
            onClick={handlePreview}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border-strong bg-bg px-3 text-xs font-semibold text-ink hover:bg-surface-muted cursor-pointer disabled:opacity-60"
          >
            {previewing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Preview
          </button>
          <button
            type="submit"
            disabled={isPending}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-60 cursor-pointer"
          >
            {isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {existing ? "Save question" : "Add question"}
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-border bg-danger-soft px-3 py-2 text-xs text-ink">
          {error}
        </div>
      )}
      {success && (
        <div role="status" className="flex items-center gap-1.5 rounded-xl border border-border bg-success-soft px-3 py-2 text-xs text-success-text">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {success}
        </div>
      )}
    </form>
  );
}

export function ChapterQuestionsManager({
  chapterId,
  publicQuestionsUrl,
  questions,
}: {
  chapterId: string;
  publicQuestionsUrl?: string;
  questions: ChapterQuestionRow[];
}) {
  return (
    <section className="rounded-3xl border border-border bg-surface p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="flex items-center gap-2 text-xl font-bold text-ink">
            <HelpCircle className="h-5 w-5 text-primary-text" aria-hidden="true" />
            Practice questions ({questions.length})
          </h2>
          <p className="text-xs text-ink-muted">
            Answers stay collapsed on the student page until clicked, and all
            answers expand automatically when printing.
          </p>
        </div>

        {questions.length > 0 && publicQuestionsUrl && (
          <a
            href={publicQuestionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-8 items-center gap-1 rounded-full border border-border-strong bg-bg px-3 text-xs font-semibold text-ink hover:bg-surface-muted"
          >
            Open /questions
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        )}
      </div>

      <div className="rounded-2xl border border-border bg-bg p-4">
        <p className="mb-3 text-sm font-bold text-ink">Add new question</p>
        <QuestionForm chapterId={chapterId} />
      </div>

      {questions.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border bg-bg p-5 text-sm text-ink-muted">
          No questions added yet. Add a question and model answer above.
        </p>
      ) : (
        <ul className="space-y-3">
          {questions.map((q, idx) => {
            const prev = idx > 0 ? questions[idx - 1] : null;
            const next = idx < questions.length - 1 ? questions[idx + 1] : null;
            return (
              <li
                key={q.id}
                className="rounded-2xl border border-border bg-bg p-4 space-y-3"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md bg-primary-soft px-2 py-0.5 text-[11px] font-bold text-primary-text tabular-nums">
                        Q{idx + 1}
                      </span>
                      {q.source && (
                        <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[11px] font-semibold text-ink-muted">
                          {q.source}
                        </span>
                      )}
                      {q.attempt && (
                        <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent-text">
                          {q.attempt}
                        </span>
                      )}
                    </div>
                    <div
                      className="cs-study-note text-sm line-clamp-3"
                      dangerouslySetInnerHTML={{ __html: q.question_html }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <PublishSwitch
                      published={q.published}
                      label={`Toggle publish for question ${idx + 1}`}
                      onToggle={(val) =>
                        toggleQuestionPublishedAction(q.id, chapterId, val)
                      }
                    />
                    <MoveOrderButton
                      direction="up"
                      disabled={!prev}
                      label={`Move question ${idx + 1} up`}
                      onMove={() =>
                        swapOrderAction("chapter_questions", q.id, prev!.id, [
                          `/admin/chapters/${chapterId}`,
                        ])
                      }
                    />
                    <MoveOrderButton
                      direction="down"
                      disabled={!next}
                      label={`Move question ${idx + 1} down`}
                      onMove={() =>
                        swapOrderAction("chapter_questions", q.id, next!.id, [
                          `/admin/chapters/${chapterId}`,
                        ])
                      }
                    />
                    <ConfirmDeleteButton
                      itemName={`Question ${idx + 1}`}
                      cascadeWarning="Permanently deletes this question and its model answer from the chapter."
                      onConfirm={() => deleteQuestionAction(q.id, chapterId)}
                    />
                  </div>
                </div>

                <details className="rounded-xl border border-border bg-surface p-3">
                  <summary className="cursor-pointer text-xs font-semibold text-ink-muted">
                    Edit question &amp; answer
                  </summary>
                  <div className="pt-3">
                    <QuestionForm key={q.updated_at} chapterId={chapterId} existing={q} />
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
