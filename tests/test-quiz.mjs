import assert from "node:assert/strict";
import {
  computeQuizScore,
  deriveActiveMistakes,
  normalizeQuizOptions,
  parseBulkQuizText,
} from "../lib/quiz.ts";

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

test("normalizeQuizOptions accepts exactly 4 non-empty strings", () => {
  assert.deepEqual(normalizeQuizOptions(["A", "B", "C", "D"]), ["A", "B", "C", "D"]);
  assert.equal(normalizeQuizOptions(["A", "B", "C"]), null);
  assert.equal(normalizeQuizOptions(["A", " ", "C", "D"]), null);
  assert.equal(normalizeQuizOptions("not-array"), null);
});

test("computeQuizScore tallies marks, counts, and accuracy accurately", () => {
  const items = [
    { id: "q1", marks: 1 },
    { id: "q2", marks: 2 },
    { id: "q3", marks: 2 },
    { id: "q4", marks: 1 },
  ];
  const score = computeQuizScore(items, {
    q1: { quizQuestionId: "q1", isCorrect: true, marks: 1 },
    q2: { quizQuestionId: "q2", isCorrect: false, marks: 2 },
    q3: { quizQuestionId: "q3", isCorrect: true, marks: 2 },
  });
  assert.equal(score.totalQuestions, 4);
  assert.equal(score.answeredCount, 3);
  assert.equal(score.correctCount, 2);
  assert.equal(score.wrongCount, 1);
  assert.equal(score.earnedMarks, 3);
  assert.equal(score.totalMarks, 6);
  assert.equal(score.accuracyPercent, 67);
});

test("computeQuizScore handles empty session without NaN", () => {
  const score = computeQuizScore([], {});
  assert.equal(score.accuracyPercent, 0);
  assert.equal(score.totalMarks, 0);
});

test("deriveActiveMistakes keeps wrong answers and clears mastered retries", () => {
  const active = deriveActiveMistakes([
    // q1: wrong then right -> MASTERED (must NOT be in active list)
    { quiz_question_id: "q1", is_correct: false, attempted_at: "2027-01-01T10:00:00Z" },
    { quiz_question_id: "q1", is_correct: true, attempted_at: "2027-01-01T11:00:00Z" },
    // q2: wrong twice -> ACTIVE (wrong_count = 2)
    { quiz_question_id: "q2", is_correct: false, attempted_at: "2027-01-01T09:00:00Z" },
    { quiz_question_id: "q2", is_correct: false, attempted_at: "2027-01-01T12:00:00Z" },
    // q3: right then wrong -> ACTIVE (wrong_count = 1)
    { quiz_question_id: "q3", is_correct: true, attempted_at: "2027-01-01T08:00:00Z" },
    { quiz_question_id: "q3", is_correct: false, attempted_at: "2027-01-01T13:00:00Z" },
  ]);

  assert.equal(active.length, 2);
  assert.equal(active[0].quiz_question_id, "q3");
  assert.equal(active[0].wrong_count, 1);
  assert.equal(active[1].quiz_question_id, "q2");
  assert.equal(active[1].wrong_count, 2);
});

test("parseBulkQuizText parses multiple MCQ blocks and validates errors", () => {
  const input = `
Q: What is a deed?
A: Oral promise
B: Signed, sealed, delivered document
C: Informal memo
D: Court decree
ANS: B
EXP: A deed is executed with formal signatures.
DIFF: easy
MARKS: 2
SRC: ICSI SM

---

Q: Broken block missing D
A: One
B: Two
C: Three
ANS: A
`;
  const res = parseBulkQuizText(input);
  assert.equal(res.questions.length, 1);
  assert.equal(res.questions[0].correctIndex, 1);
  assert.equal(res.questions[0].marks, 2);
  assert.equal(res.questions[0].difficulty, "easy");
  assert.equal(res.questions[0].source, "ICSI SM");
  assert.equal(res.errors.length, 1);
  assert.match(res.errors[0], /Block 2/);
});

test("parseBulkQuizText rejects invalid ANS and empty input", () => {
  assert.equal(parseBulkQuizText("   ").errors.length, 1);
  const bad = parseBulkQuizText("Q: Test\nA: 1\nB: 2\nC: 3\nD: 4\nANS: Z");
  assert.equal(bad.questions.length, 0);
  assert.match(bad.errors[0], /invalid "ANS:"/i);
});

console.log(`\nAll ${passed} quiz logic tests passed!`);
