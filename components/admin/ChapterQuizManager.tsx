"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  CheckCircle2,
  ClipboardPaste,
  ExternalLink,
  ListChecks,
  Loader2,
  Save,
} from "lucide-react";
import { ConfirmDeleteButton, PublishSwitch } from "./AdminPrimitives";
import {
  bulkCreateQuizQuestionsAction,
  deleteQuizQuestionAction,
  saveQuizQuestionAction,
  toggleQuizQuestionPublishedAction,
} from "@/lib/supabase/quizActions";
import type { QuizDifficulty } from "@/lib/quiz";

export interface AdminQuizQuestionRow {
  id: string;
  chapter_id: string;
  question_html: string;
  options: [string, string, string, string];
  correct_index: number;
  explanation_html: string;
  difficulty: QuizDifficulty;
  marks: number;
  source: string;
  published: boolean;
  sort_order: number;
}

const LETTERS = ["A", "B", "C", "D"] as const;

const BULK_PLACEHOLDER = `Q: Which section governs...
A: Option one
B: Option two
C: Option three
D: Option four
ANS: B
EXP: Brief explanation (optional)
DIFF: medium
MARKS: 1
SRC: ICSI Dec 2025

---

Q: Second question...`;

function QuizQuestionForm({
  chapterId,
  existing,
  onDone,
}: {
  chapterId: string;
  existing?: AdminQuizQuestionRow;
  onDone?: () => void;
}) {
  const router = useRouter();
  const [questionHtml, setQuestionHtml] = useState(existing?.question_html ?? "");
  const [options, setOptions] = useState<[string, string, string, string]>(
    existing?.options ?? ["", "", "", ""]
  );
  const [correctIndex, setCorrectIndex] = useState<number>(existing?.correct_index ?? 0);
  const [explanationHtml, setExplanationHtml] = useState(existing?.explanation_html ?? "");
  const [difficulty, setDifficulty] = useState<QuizDifficulty>(existing?.difficulty ?? "medium");
  const [marks, setMarks] = useState<number>(existing?.marks ?? 1);
  const [source, setSource] = useState(existing?.source ?? "");
  const [published, setPublished] = useState(existing?.published ?? false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const updateOption = (idx: number, val: string) => {
    setOptions((prev) => {
      const next: [string, string, string, string] = [...prev] as [
        string,
        string,
        string,
        string,
      ];
      next[idx] = val;
      return next;
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    startTransition(async () => {
      const res = await saveQuizQuestionAction({
        id: existing?.id,
        chapterId,
        questionHtml,
        options,
        correctIndex,
        explanationHtml,
        difficulty,
        marks,
        source,
        published,
      });

      if (res.error) {
        setError(res.error);
      } else {
        setSuccess(res.message ?? "Saved.");
        if (!existing) {
          setQuestionHtml("");
          setOptions(["", "", "", ""]);
          setCorrectIndex(0);
          setExplanationHtml("");
          setSource("");
        }
        onDone?.();
        router.refresh();
      }
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <label className="block space-y-1 text-xs font-semibold text-ink-muted">
        <span>Question (text or safe HTML)</span>
        <textarea
          rows={2}
          required
          disabled={isPending}
          value={questionHtml}
          onChange={(e) => setQuestionHtml(e.target.value)}
          placeholder="Which document records a transfer of immovable property?"
          className="w-full rounded-xl border border-border-strong bg-bg p-3 text-sm font-normal text-ink"
        />
      </label>

      <div className="space-y-2">
        <p className="text-xs font-semibold text-ink-muted">
          Options (select the radio button for the correct answer)
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {LETTERS.map((letter, idx) => (
            <label
              key={letter}
              className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm ${
                correctIndex === idx
                  ? "border-success bg-success-soft/45"
                  : "border-border-strong bg-bg"
              }`}
            >
              <input
                type="radio"
                name={`correct-${existing?.id ?? "new"}`}
                checked={correctIndex === idx}
                onChange={() => setCorrectIndex(idx)}
                disabled={isPending}
                className="h-4 w-4 accent-success"
              />
              <span className="text-xs font-bold text-ink-muted">{letter}</span>
              <input
                type="text"
                required
                disabled={isPending}
                value={options[idx]}
                onChange={(e) => updateOption(idx, e.target.value)}
                placeholder={`Option ${letter}`}
                className="w-full bg-transparent text-sm text-ink outline-none"
              />
            </label>
          ))}
        </div>
      </div>

      <label className="block space-y-1 text-xs font-semibold text-ink-muted">
        <span>Explanation (shown only AFTER student answers)</span>
        <textarea
          rows={2}
          disabled={isPending}
          value={explanationHtml}
          onChange={(e) => setExplanationHtml(e.target.value)}
          placeholder="Brief explanation citing section/case law..."
          className="w-full rounded-xl border border-border-strong bg-bg p-3 text-xs font-normal text-ink"
        />
      </label>

      <div className="grid gap-3 sm:grid-cols-3">
        <select
          value={difficulty}
          disabled={isPending}
          onChange={(e) => setDifficulty(e.target.value as QuizDifficulty)}
          className="h-10 rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink"
        >
          <option value="easy">Easy</option>
          <option value="medium">Medium</option>
          <option value="hard">Hard</option>
        </select>
        <input
          type="number"
          min={1}
          max={5}
          value={marks}
          disabled={isPending}
          onChange={(e) => setMarks(Number(e.target.value) || 1)}
          placeholder="Marks (1–5)"
          className="h-10 rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink"
        />
        <input
          type="text"
          maxLength={120}
          disabled={isPending}
          value={source}
          onChange={(e) => setSource(e.target.value)}
          placeholder="Source (e.g. ICSI Dec 2025)"
          className="h-10 rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <label className="inline-flex items-center gap-2 text-xs font-semibold text-ink cursor-pointer">
          <input
            type="checkbox"
            checked={published}
            disabled={isPending}
            onChange={(e) => setPublished(e.target.checked)}
            className="h-4 w-4 rounded border-border-strong accent-primary"
          />
          Published
        </label>
        <button
          type="submit"
          disabled={isPending}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-50 cursor-pointer"
        >
          {isPending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {existing ? "Save changes" : "Add quiz question"}
        </button>
      </div>

      {error && (
        <p role="alert" className="text-xs font-medium text-danger">
          {error}
        </p>
      )}
      {success && (
        <p role="status" className="inline-flex items-center gap-1 text-xs font-medium text-success-text">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          {success}
        </p>
      )}
    </form>
  );
}

export function ChapterQuizManager({
  chapterId,
  publicChapterUrl,
  questions,
  tableReady,
}: {
  chapterId: string;
  publicChapterUrl: string;
  questions: AdminQuizQuestionRow[];
  tableReady: boolean;
}) {
  const router = useRouter();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showBulk, setShowBulk] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [bulkPublished, setBulkPublished] = useState(false);
  const [bulkMsg, setBulkMsg] = useState<{ ok?: string; error?: string; details?: string[] } | null>(
    null
  );
  const [isBulkPending, startBulkTransition] = useTransition();

  const handleBulkImport = (e: React.FormEvent) => {
    e.preventDefault();
    setBulkMsg(null);
    startBulkTransition(async () => {
      const res = await bulkCreateQuizQuestionsAction({
        chapterId,
        rawText: bulkText,
        published: bulkPublished,
      });
      if (res.error) {
        setBulkMsg({ error: res.error, details: res.parseErrors });
      } else {
        setBulkMsg({ ok: res.message, details: res.parseErrors });
        setBulkText("");
        router.refresh();
      }
    });
  };

  return (
    <section className="rounded-3xl border border-border bg-surface p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h2 className="flex items-center gap-2 text-xl font-bold text-ink">
            <ListChecks className="h-5 w-5 text-primary-text" aria-hidden="true" />
            Quiz MCQs ({questions.length})
          </h2>
          <p className="text-xs text-ink-muted">
            Answers are checked server-side — <code>correct_index</code> is never
            sent to students before they submit.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowBulk((v) => !v)}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border-strong bg-surface px-3 text-xs font-semibold text-ink hover:bg-surface-muted cursor-pointer"
          >
            <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
            {showBulk ? "Hide bulk paste" : "Bulk paste MCQs"}
          </button>
          <a
            href={`${publicChapterUrl}/quiz`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border-strong bg-surface px-3 text-xs font-semibold text-ink hover:bg-surface-muted"
          >
            Open quiz
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      </div>

      {!tableReady && (
        <div
          role="alert"
          className="rounded-2xl border border-border bg-accent-soft px-4 py-3 text-xs font-medium text-ink"
        >
          Quiz tables are not created yet. Run{" "}
          <code>supabase/migrations/20270101000400_quiz_mode.sql</code> in
          Supabase SQL Editor to enable quiz questions and the Mistake notebook.
        </div>
      )}

      {showBulk && tableReady && (
        <form
          onSubmit={handleBulkImport}
          className="rounded-2xl border border-dashed border-border-strong bg-bg p-4 space-y-3"
        >
          <p className="text-xs font-semibold text-ink">
            Bulk paste MCQs (separate blocks with a blank line or <code>---</code>)
          </p>
          <textarea
            rows={10}
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            placeholder={BULK_PLACEHOLDER}
            className="w-full rounded-xl border border-border-strong bg-surface p-3 font-mono text-xs text-ink"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={bulkPublished}
                onChange={(e) => setBulkPublished(e.target.checked)}
                className="h-4 w-4 rounded accent-primary"
              />
              Publish immediately
            </label>
            <button
              type="submit"
              disabled={isBulkPending || !bulkText.trim()}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-50 cursor-pointer"
            >
              {isBulkPending && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              Import MCQs
            </button>
          </div>
          {bulkMsg?.error && (
            <p role="alert" className="text-xs font-medium text-danger">
              {bulkMsg.error}
            </p>
          )}
          {bulkMsg?.ok && (
            <p role="status" className="text-xs font-medium text-success-text">
              {bulkMsg.ok}
            </p>
          )}
          {bulkMsg?.details && bulkMsg.details.length > 0 && (
            <ul className="list-disc pl-5 text-xs text-danger space-y-0.5">
              {bulkMsg.details.map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
          )}
        </form>
      )}

      {tableReady && (
        <div className="rounded-2xl border border-border bg-bg p-4">
          <p className="mb-3 text-xs font-bold uppercase tracking-wider text-ink-muted">
            Add new MCQ
          </p>
          <QuizQuestionForm chapterId={chapterId} />
        </div>
      )}

      {questions.length > 0 && (
        <ul className="space-y-3">
          {questions.map((q, idx) => (
            <li
              key={q.id}
              className="rounded-2xl border border-border bg-bg p-4 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-ink-muted">
                    <span>Q{idx + 1}</span>
                    <span className="rounded bg-surface-muted px-1.5 py-0.5 capitalize">
                      {q.difficulty}
                    </span>
                    <span className="rounded bg-primary-soft px-1.5 py-0.5 text-primary-text">
                      {q.marks}m · Ans: {LETTERS[q.correct_index] ?? "?"}
                    </span>
                    {q.source && <span>{q.source}</span>}
                  </div>
                  <div
                    className="text-sm font-medium text-ink line-clamp-2"
                    dangerouslySetInnerHTML={{ __html: q.question_html }}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <PublishSwitch
                    published={q.published}
                    label={`Publish quiz Q${idx + 1}`}
                    onToggle={async (next) => {
                      const res = await toggleQuizQuestionPublishedAction(
                        q.id,
                        chapterId,
                        next
                      );
                      if (res.ok) router.refresh();
                      return res;
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setEditingId(editingId === q.id ? null : q.id)}
                    className="inline-flex h-8 items-center rounded-lg border border-border-strong bg-surface px-3 text-xs font-semibold text-ink hover:bg-surface-muted cursor-pointer"
                  >
                    {editingId === q.id ? "Close" : "Edit"}
                  </button>
                  <ConfirmDeleteButton
                    itemName={`Quiz Q${idx + 1}`}
                    cascadeWarning="Deleting this MCQ also removes all student quiz attempts linked to it."
                    onConfirm={async () => {
                      const res = await deleteQuizQuestionAction(q.id, chapterId);
                      if (res.ok) router.refresh();
                      return res;
                    }}
                  />
                </div>
              </div>

              {editingId === q.id && (
                <div className="border-t border-border pt-3">
                  <QuizQuestionForm
                    chapterId={chapterId}
                    existing={q}
                    onDone={() => setEditingId(null)}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
