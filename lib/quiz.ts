export type QuizDifficulty = "easy" | "medium" | "hard";

export interface QuizQuestionInput {
  questionHtml: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanationHtml: string;
  difficulty: QuizDifficulty;
  marks: number;
  source: string;
}

export interface QuizAttemptOutcome {
  quizQuestionId: string;
  isCorrect: boolean;
  marks: number;
}

export interface QuizScoreSummary {
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  wrongCount: number;
  earnedMarks: number;
  totalMarks: number;
  accuracyPercent: number;
}

export const QUIZ_SESSION_SIZE = 10;

export function isQuizDifficulty(val: string): val is QuizDifficulty {
  return val === "easy" || val === "medium" || val === "hard";
}

export function normalizeQuizOptions(raw: unknown): [string, string, string, string] | null {
  if (!Array.isArray(raw) || raw.length !== 4) return null;
  const cleaned = raw.map((item) => (typeof item === "string" ? item.trim() : ""));
  if (cleaned.some((s) => s.length === 0)) return null;
  return [cleaned[0], cleaned[1], cleaned[2], cleaned[3]];
}

export function computeQuizScore(
  items: Array<{ id: string; marks: number }>,
  outcomes: Record<string, QuizAttemptOutcome | undefined>
): QuizScoreSummary {
  let answeredCount = 0;
  let correctCount = 0;
  let wrongCount = 0;
  let earnedMarks = 0;
  let totalMarks = 0;

  for (const item of items) {
    const m = Number.isFinite(item.marks) && item.marks > 0 ? item.marks : 1;
    totalMarks += m;
    const out = outcomes[item.id];
    if (!out) continue;
    answeredCount += 1;
    if (out.isCorrect) {
      correctCount += 1;
      earnedMarks += m;
    } else {
      wrongCount += 1;
    }
  }

  const accuracyPercent =
    answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0;

  return {
    totalQuestions: items.length,
    answeredCount,
    correctCount,
    wrongCount,
    earnedMarks,
    totalMarks,
    accuracyPercent,
  };
}

/**
 * Pure mirror of `get_my_mistake_notebook()` mastery logic for tests:
 * a question stays in the mistake notebook only when the user's most recent
 * attempt is wrong. A later correct retry removes it (mastered).
 */
export function deriveActiveMistakes(
  attempts: Array<{
    quiz_question_id: string;
    is_correct: boolean;
    attempted_at: string;
  }>
): Array<{ quiz_question_id: string; wrong_count: number; last_wrong_at: string }> {
  const byQ = new Map<
    string,
    Array<{ is_correct: boolean; attempted_at: string }>
  >();

  for (const a of attempts) {
    const list = byQ.get(a.quiz_question_id) ?? [];
    list.push({ is_correct: a.is_correct, attempted_at: a.attempted_at });
    byQ.set(a.quiz_question_id, list);
  }

  const active: Array<{
    quiz_question_id: string;
    wrong_count: number;
    last_wrong_at: string;
  }> = [];

  for (const [qid, list] of byQ.entries()) {
    list.sort((a, b) => (a.attempted_at < b.attempted_at ? 1 : -1));
    if (list[0]?.is_correct === false) {
      active.push({
        quiz_question_id: qid,
        wrong_count: list.filter((x) => !x.is_correct).length,
        last_wrong_at: list[0].attempted_at,
      });
    }
  }

  return active.sort((a, b) => (a.last_wrong_at < b.last_wrong_at ? 1 : -1));
}

export interface BulkQuizParseResult {
  questions: QuizQuestionInput[];
  errors: string[];
}

const ANS_MAP: Record<string, 0 | 1 | 2 | 3> = {
  A: 0,
  B: 1,
  C: 2,
  D: 3,
  "1": 0,
  "2": 1,
  "3": 2,
  "4": 3,
};

/**
 * Parses bulk-pasted MCQ blocks separated by blank lines or `---`.
 * Example block:
 *   Q: Which section governs...
 *   A: Section 10
 *   B: Section 12
 *   C: Section 14
 *   D: Section 16
 *   ANS: B
 *   EXP: Section 12 covers...
 *   DIFF: medium
 *   MARKS: 1
 *   SRC: ICSI Dec 2025
 */
export function parseBulkQuizText(raw: string): BulkQuizParseResult {
  const normalized = raw.replace(/\r\n/g, "\n").trim();
  if (!normalized) return { questions: [], errors: ["Paste at least one question block."] };

  const blocks = normalized
    .split(/\n\s*---+\s*\n|\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  const questions: QuizQuestionInput[] = [];
  const errors: string[] = [];

  blocks.forEach((block, idx) => {
    const label = `Block ${idx + 1}`;
    const fields: Record<string, string> = {};
    let lastKey: string | null = null;

    for (const rawLine of block.split("\n")) {
      const line = rawLine.trim();
      if (!line) continue;
      const m = line.match(/^(Q|A|B|C|D|ANS|EXP|DIFF|MARKS|SRC)\s*:\s*(.*)$/i);
      if (m) {
        lastKey = m[1].toUpperCase();
        fields[lastKey] = m[2].trim();
      } else if (lastKey) {
        fields[lastKey] = `${fields[lastKey]} ${line}`.trim();
      }
    }

    if (!fields.Q) {
      errors.push(`${label}: missing "Q:" line.`);
      return;
    }

    const opts: [string, string, string, string] = [
      fields.A ?? "",
      fields.B ?? "",
      fields.C ?? "",
      fields.D ?? "",
    ];
    if (opts.some((o) => !o)) {
      errors.push(`${label}: options A, B, C, and D are all required.`);
      return;
    }

    const ansKey = (fields.ANS ?? "").toUpperCase().replace(/^OPTION\s+/, "").trim();
    const correctIndex = ANS_MAP[ansKey];
    if (correctIndex === undefined) {
      errors.push(`${label}: invalid "ANS:" value (use A, B, C, or D).`);
      return;
    }

    const diffRaw = (fields.DIFF ?? "medium").toLowerCase();
    const difficulty: QuizDifficulty = isQuizDifficulty(diffRaw) ? diffRaw : "medium";

    const parsedMarks = Number.parseInt(fields.MARKS ?? "1", 10);
    const marks = Number.isFinite(parsedMarks)
      ? Math.max(1, Math.min(5, parsedMarks))
      : 1;

    questions.push({
      questionHtml: fields.Q,
      options: opts,
      correctIndex,
      explanationHtml: fields.EXP ?? "",
      difficulty,
      marks,
      source: (fields.SRC ?? "").slice(0, 120),
    });
  });

  return { questions, errors };
}
