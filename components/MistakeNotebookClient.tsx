"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Sparkles,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/Primitives";
import { submitQuizAnswerAction } from "@/lib/supabase/quizActions";

export interface MistakeItem {
  quiz_question_id: string;
  chapter_title: string;
  chapter_slug: string;
  paper_code: string;
  paper_slug: string;
  course_slug: string;
  course_short_name: string;
  question_html: string;
  options: [string, string, string, string];
  difficulty: string;
  marks: number;
  source: string;
  wrong_count: number;
}

const LETTERS = ["A", "B", "C", "D"] as const;

type RetryState = {
  selectedIndex: number;
  isCorrect: boolean;
  correctIndex: number;
  explanationHtml: string;
};

function MistakeCard({
  item,
  onMastered,
}: {
  item: MistakeItem;
  onMastered: (id: string) => void;
}) {
  const [selected, setSelected] = useState<number | null>(null);
  const [result, setResult] = useState<RetryState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const chapterHref = `/courses/${item.course_slug}/${item.paper_slug}/${item.chapter_slug}/quiz`;

  const handleRetry = () => {
    if (selected === null) return;
    setError(null);

    startTransition(async () => {
      const res = await submitQuizAnswerAction(item.quiz_question_id, selected);
      if (res.error) {
        setError(res.error);
        return;
      }

      setResult({
        selectedIndex: selected,
        isCorrect: Boolean(res.isCorrect),
        correctIndex: res.correctIndex ?? 0,
        explanationHtml: res.explanationHtml ?? "",
      });

      if (res.isCorrect) {
        onMastered(item.quiz_question_id);
      }
    });
  };

  return (
    <article className="rounded-3xl border border-border bg-surface p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="neutral">
            {item.course_short_name} · Paper {item.paper_code}
          </Badge>
          <Badge tone="danger">
            Missed {item.wrong_count} {item.wrong_count === 1 ? "time" : "times"}
          </Badge>
          <Badge tone="primary">{item.difficulty}</Badge>
        </div>
        <Link
          href={chapterHref}
          className="inline-flex items-center gap-1 text-xs font-semibold text-primary-text hover:underline"
        >
          {item.chapter_title}
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      <div
        className="cs-study-note text-sm font-medium leading-relaxed text-ink sm:text-base"
        dangerouslySetInnerHTML={{ __html: item.question_html }}
      />

      <div className="space-y-2">
        {item.options.map((opt, idx) => {
          const isPicked = selected === idx || result?.selectedIndex === idx;
          const isRight = result?.correctIndex === idx;
          const isWrongPick = result && isPicked && !result.isCorrect;

          let tone = "border-border bg-bg text-ink hover:bg-surface-muted/60";
          if (result) {
            if (isRight) tone = "border-success bg-success-soft text-ink";
            else if (isWrongPick) tone = "border-danger bg-danger-soft text-ink";
            else tone = "border-border bg-bg/60 text-ink-muted";
          } else if (isPicked) {
            tone = "border-primary bg-primary-soft/60 text-ink";
          }

          return (
            <button
              key={idx}
              type="button"
              disabled={Boolean(result?.isCorrect) || isPending}
              onClick={() => {
                setResult(null);
                setSelected(idx);
              }}
              className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left text-sm transition-colors cursor-pointer disabled:cursor-default ${tone}`}
            >
              <span
                className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[11px] font-bold ${
                  result && isRight
                    ? "bg-success text-white"
                    : isWrongPick
                      ? "bg-danger text-white"
                      : isPicked
                        ? "bg-primary text-white"
                        : "bg-surface border border-border text-ink-muted"
                }`}
              >
                {LETTERS[idx]}
              </span>
              <span className="flex-1">{opt}</span>
              {result && isRight && (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-success-text" aria-hidden="true" />
              )}
              {isWrongPick && (
                <XCircle className="h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
              )}
            </button>
          );
        })}
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-border bg-danger-soft px-3.5 py-2.5 text-xs text-ink"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <div
          role="status"
          className={`rounded-2xl border p-3.5 text-xs sm:text-sm space-y-1.5 ${
            result.isCorrect
              ? "border-success/40 bg-success-soft/70 text-ink"
              : "border-danger/40 bg-danger-soft/70 text-ink"
          }`}
        >
          <p className="font-bold">
            {result.isCorrect
              ? "Mastered! Removed from your active mistake list."
              : `Still wrong — correct option is ${LETTERS[result.correctIndex]}. Try again later!`}
          </p>
          {result.explanationHtml && (
            <div
              className="cs-study-note leading-relaxed"
              dangerouslySetInnerHTML={{ __html: result.explanationHtml }}
            />
          )}
        </div>
      )}

      {!result?.isCorrect && (
        <div className="flex justify-end">
          <button
            type="button"
            disabled={selected === null || isPending}
            onClick={handleRetry}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
          >
            {isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            Submit retry
          </button>
        </div>
      )}
    </article>
  );
}

export function MistakeNotebookClient({
  initialItems,
}: {
  initialItems: MistakeItem[];
}) {
  const [masteredIds, setMasteredIds] = useState<string[]>([]);

  const handleMastered = (id: string) => {
    setMasteredIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  };

  const remaining = initialItems.length - masteredIds.length;

  if (initialItems.length === 0) {
    return (
      <div className="rounded-3xl border border-dashed border-border bg-surface p-10 text-center space-y-3">
        <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-success-soft text-success-text">
          <Sparkles className="h-6 w-6" aria-hidden="true" />
        </span>
        <h2 className="text-xl font-bold text-ink">No active mistakes!</h2>
        <p className="mx-auto max-w-md text-sm text-ink-muted">
          Questions you miss in chapter quizzes will automatically show up here
          so you can retry them until mastered.
        </p>
        <Link
          href="/courses"
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-white hover:bg-primary-hover"
        >
          Browse courses
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-ink-muted tabular-nums">
        <span>
          <strong className="text-ink">{remaining}</strong> active{" "}
          {remaining === 1 ? "mistake" : "mistakes"} left to master
        </span>
        {masteredIds.length > 0 && (
          <Badge tone="success">
            {masteredIds.length} mastered this session
          </Badge>
        )}
      </div>

      <div className="space-y-4">
        {initialItems.map((item) => (
          <MistakeCard
            key={item.quiz_question_id}
            item={item}
            onMastered={handleMastered}
          />
        ))}
      </div>
    </div>
  );
}
