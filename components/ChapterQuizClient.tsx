"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Trophy,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/Primitives";
import {
  computeQuizScore,
  type QuizAttemptOutcome,
  type QuizDifficulty,
} from "@/lib/quiz";
import { submitQuizAnswerAction } from "@/lib/supabase/quizActions";

export interface SafeQuizQuestionItem {
  id: string;
  question_html: string;
  options: [string, string, string, string];
  difficulty: QuizDifficulty;
  marks: number;
  source: string;
}

const LETTERS = ["A", "B", "C", "D"] as const;

type AnswerFeedback = {
  selectedIndex: number;
  isCorrect: boolean;
  correctIndex: number;
  explanationHtml: string;
  marks: number;
};

export function ChapterQuizClient({
  questions,
  chapterTitle,
}: {
  questions: SafeQuizQuestionItem[];
  chapterTitle: string;
}) {
  const [sessionId, setSessionId] = useState(0);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [feedbackMap, setFeedbackMap] = useState<Record<string, AnswerFeedback>>({});
  const [error, setError] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);
  const [isPending, startTransition] = useTransition();

  const total = questions.length;
  const activeQ = questions[currentIndex];
  const currentFeedback = activeQ ? feedbackMap[activeQ.id] : undefined;

  const outcomes = useMemo(() => {
    const out: Record<string, QuizAttemptOutcome | undefined> = {};
    for (const [id, fb] of Object.entries(feedbackMap)) {
      out[id] = {
        quizQuestionId: id,
        isCorrect: fb.isCorrect,
        marks: fb.marks,
      };
    }
    return out;
  }, [feedbackMap]);

  const score = useMemo(
    () => computeQuizScore(questions, outcomes),
    [questions, outcomes]
  );

  const handleCheck = () => {
    if (!activeQ || selected === null || currentFeedback) return;
    setError(null);

    startTransition(async () => {
      const res = await submitQuizAnswerAction(activeQ.id, selected);
      if (res.error) {
        setError(res.error);
        return;
      }

      setFeedbackMap((prev) => ({
        ...prev,
        [activeQ.id]: {
          selectedIndex: selected,
          isCorrect: Boolean(res.isCorrect),
          correctIndex: res.correctIndex ?? 0,
          explanationHtml: res.explanationHtml ?? "",
          marks: res.marks ?? activeQ.marks,
        },
      }));
    });
  };

  const handleNext = () => {
    setError(null);
    setSelected(null);
    if (currentIndex + 1 >= total) {
      setFinished(true);
    } else {
      setCurrentIndex((i) => i + 1);
    }
  };

  const handleRestart = () => {
    setSessionId((s) => s + 1);
    setCurrentIndex(0);
    setSelected(null);
    setFeedbackMap({});
    setError(null);
    setFinished(false);
  };

  if (total === 0) {
    return (
      <div className="rounded-3xl border border-border bg-surface p-8 text-center text-sm text-ink-muted">
        No published quiz questions for this chapter yet.
      </div>
    );
  }

  if (finished) {
    return (
      <section className="mx-auto max-w-2xl rounded-3xl border border-border bg-surface p-6 sm:p-8 space-y-6 text-center">
        <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-soft text-primary-text">
          <Trophy className="h-7 w-7" aria-hidden="true" />
        </span>

        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            Session complete
          </p>
          <h2 className="text-2xl font-bold text-ink sm:text-3xl">
            {score.correctCount} / {score.totalQuestions} correct ({score.accuracyPercent}%)
          </h2>
          <p className="text-sm text-ink-muted tabular-nums">
            Marks earned: {score.earnedMarks} / {score.totalMarks} · {chapterTitle}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3 rounded-2xl border border-border bg-bg p-4 text-center">
          <div>
            <p className="text-xs text-ink-muted">Correct</p>
            <p className="text-xl font-bold text-success-text tabular-nums">
              {score.correctCount}
            </p>
          </div>
          <div>
            <p className="text-xs text-ink-muted">Wrong</p>
            <p className="text-xl font-bold text-danger tabular-nums">
              {score.wrongCount}
            </p>
          </div>
          <div>
            <p className="text-xs text-ink-muted">Accuracy</p>
            <p className="text-xl font-bold text-ink tabular-nums">
              {score.accuracyPercent}%
            </p>
          </div>
        </div>

        {score.wrongCount > 0 && (
          <p className="text-sm text-ink-muted">
            Wrong answers were automatically saved to your{" "}
            <Link
              href="/mistakes"
              className="font-semibold text-primary-text hover:underline"
            >
              Mistake notebook
            </Link>{" "}
            so you can retry them until mastered.
          </p>
        )}

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={handleRestart}
            className="inline-flex h-11 items-center gap-2 rounded-xl border border-border-strong bg-surface px-5 text-sm font-semibold text-ink hover:bg-surface-muted cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Try again
          </button>
          {score.wrongCount > 0 && (
            <Link
              href="/mistakes"
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-white hover:bg-primary-hover"
            >
              Review mistakes
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
        </div>
      </section>
    );
  }

  const pct = Math.round(((currentIndex + (currentFeedback ? 1 : 0)) / total) * 100);

  return (
    <div key={sessionId} className="mx-auto max-w-3xl space-y-5">
      {/* Progress bar */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-ink-muted tabular-nums">
          <span>
            Question {currentIndex + 1} of {total}
          </span>
          <span>
            Score so far: {score.correctCount}/{score.answeredCount}
          </span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted">
          <div
            className="h-full rounded-full bg-primary transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {/* Question card */}
      <article className="rounded-3xl border border-border bg-surface p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="neutral">{activeQ.difficulty}</Badge>
          <Badge tone="primary">
            {activeQ.marks} {activeQ.marks === 1 ? "mark" : "marks"}
          </Badge>
          {activeQ.source && (
            <span className="text-xs font-medium text-ink-muted">
              {activeQ.source}
            </span>
          )}
        </div>

        <div
          className="cs-study-note text-base font-medium leading-relaxed text-ink sm:text-lg"
          dangerouslySetInnerHTML={{ __html: activeQ.question_html }}
        />

        <fieldset className="space-y-2.5" disabled={Boolean(currentFeedback) || isPending}>
          <legend className="sr-only">Choose one option</legend>
          {activeQ.options.map((opt, idx) => {
            const isPicked = selected === idx || currentFeedback?.selectedIndex === idx;
            const isRight = currentFeedback?.correctIndex === idx;
            const isWrongPick = currentFeedback && isPicked && !currentFeedback.isCorrect;

            let tone =
              "border-border bg-bg text-ink hover:border-primary/50 hover:bg-surface-muted/60";
            if (currentFeedback) {
              if (isRight) {
                tone = "border-success bg-success-soft text-ink";
              } else if (isWrongPick) {
                tone = "border-danger bg-danger-soft text-ink";
              } else {
                tone = "border-border bg-bg/60 text-ink-muted opacity-80";
              }
            } else if (isPicked) {
              tone = "border-primary bg-primary-soft/60 text-ink ring-1 ring-primary/30";
            }

            return (
              <button
                key={idx}
                type="button"
                onClick={() => !currentFeedback && setSelected(idx)}
                className={`flex w-full items-start gap-3 rounded-2xl border p-4 text-left text-sm transition-colors cursor-pointer disabled:cursor-default ${tone}`}
              >
                <span
                  className={`mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                    currentFeedback && isRight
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
                <span className="flex-1 leading-relaxed">{opt}</span>
                {currentFeedback && isRight && (
                  <CheckCircle2
                    className="mt-0.5 h-5 w-5 shrink-0 text-success-text"
                    aria-hidden="true"
                  />
                )}
                {isWrongPick && (
                  <XCircle
                    className="mt-0.5 h-5 w-5 shrink-0 text-danger"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </fieldset>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-border bg-danger-soft px-4 py-3 text-xs font-medium text-ink"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {currentFeedback && (
          <div
            role="status"
            className={`rounded-2xl border p-4 space-y-2 ${
              currentFeedback.isCorrect
                ? "border-success/40 bg-success-soft/70"
                : "border-danger/40 bg-danger-soft/70"
            }`}
          >
            <p className="text-sm font-bold text-ink">
              {currentFeedback.isCorrect
                ? `Correct! +${currentFeedback.marks} ${currentFeedback.marks === 1 ? "mark" : "marks"}`
                : `Not quite — correct answer is option ${LETTERS[currentFeedback.correctIndex]}. Saved to Mistake notebook.`}
            </p>
            {currentFeedback.explanationHtml && (
              <div
                className="cs-study-note text-sm leading-relaxed text-ink"
                dangerouslySetInnerHTML={{ __html: currentFeedback.explanationHtml }}
              />
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
          {!currentFeedback ? (
            <button
              type="button"
              onClick={handleCheck}
              disabled={selected === null || isPending}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-6 text-sm font-semibold text-white transition-colors hover:bg-primary-hover disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
            >
              {isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              Check answer
            </button>
          ) : (
            <button
              type="button"
              onClick={handleNext}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-6 text-sm font-semibold text-white transition-colors hover:bg-primary-hover cursor-pointer"
            >
              {currentIndex + 1 >= total ? "View score" : "Next question"}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </article>
    </div>
  );
}
