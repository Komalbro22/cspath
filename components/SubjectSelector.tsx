"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Loader2,
  RotateCcw,
} from "lucide-react";
import { saveStudentSubjectsAction } from "@/lib/supabase/studentActions";
import type {
  AttemptRow,
  CourseRow,
  ElectiveSlotRow,
  PaperRow,
  RemovalReason,
} from "@/lib/supabase/types";

const REASONS: { value: RemovalReason; label: string }[] = [
  { value: "exempted", label: "Exempted" },
  { value: "already_cleared", label: "Already cleared" },
  { value: "studying_later", label: "Studying later" },
];

const REASON_LABELS: Record<RemovalReason, string> = {
  exempted: "Exempted",
  already_cleared: "Already cleared",
  studying_later: "Studying later",
};

const STEPS = [
  { id: 1, title: "Course" },
  { id: 2, title: "Groups" },
  { id: 3, title: "Compulsory" },
  { id: 4, title: "Electives" },
  { id: 5, title: "Summary" },
];

export interface UnpublishedSlotNotice {
  slot_id: string;
  slot_label: string;
  group_number: number;
}

export function SubjectSelector({
  mode,
  courses,
  readyCourseIds,
  papers,
  slots,
  attempts,
  initialFullName,
  initialCourseId,
  initialGroups,
  initialAttemptId,
  initialDailyHours,
  initialCompulsoryRemovals,
  initialElectiveChoices,
  unpublishedElectives = [],
}: {
  mode: "onboarding" | "settings";
  courses: CourseRow[];
  readyCourseIds: string[];
  papers: PaperRow[];
  slots: ElectiveSlotRow[];
  attempts: AttemptRow[];
  initialFullName: string;
  initialCourseId: string | null;
  initialGroups: (1 | 2)[];
  initialAttemptId: string | null;
  initialDailyHours: number | null;
  initialCompulsoryRemovals: Record<string, RemovalReason>;
  initialElectiveChoices: Record<
    string,
    { paper_id: string | null; reason: RemovalReason | null }
  >;
  unpublishedElectives?: UnpublishedSlotNotice[];
}) {
  const router = useRouter();
  const readySet = new Set(readyCourseIds);
  const [step, setStep] = useState(1);
  const [fullName, setFullName] = useState(initialFullName);
  const [courseId, setCourseId] = useState(
    initialCourseId && readySet.has(initialCourseId)
      ? initialCourseId
      : readyCourseIds[0] ?? courses[0]?.id ?? ""
  );
  const [groups, setGroups] = useState<(1 | 2)[]>(
    initialGroups.length > 0 ? initialGroups : [1]
  );
  const [compRemovals, setCompRemovals] = useState<Record<string, RemovalReason>>(
    initialCompulsoryRemovals
  );
  const [electiveChoices, setElectiveChoices] = useState<
    Record<string, { paper_id: string | null; reason: RemovalReason | null }>
  >(initialElectiveChoices);
  const [attemptId, setAttemptId] = useState<string>(initialAttemptId ?? "");
  const [dailyHours, setDailyHours] = useState<number>(initialDailyHours ?? 3);

  const [pendingElectiveSwitch, setPendingElectiveSwitch] = useState<{
    slotId: string;
    slotLabel: string;
    nextPaperId: string;
    nextLabel: string;
  } | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const selectedCourse = courses.find((c) => c.id === courseId);
  const hasGroups = selectedCourse ? selectedCourse.has_groups !== false : true;
  const effectiveGroups: (1 | 2)[] = hasGroups ? groups : [1];
  const visibleSteps = hasGroups
    ? STEPS
    : [
        { id: 1, title: "Course" },
        { id: 3, title: "Subjects" },
        { id: 4, title: "Electives" },
        { id: 5, title: "Summary" },
      ];
  const isSelectedCourseReady = courseId ? readySet.has(courseId) : false;
  const compulsoryPapers = papers
    .filter(
      (p) =>
        p.course_id === courseId &&
        p.paper_type === "compulsory" &&
        effectiveGroups.includes(p.group_number)
    )
    .sort((a, b) => a.group_number - b.group_number || a.sort_order - b.sort_order);

  const courseSlots = slots
    .filter((s) => s.course_id === courseId && effectiveGroups.includes(s.group_number))
    .sort((a, b) => a.group_number - b.group_number || a.paper_number - b.paper_number);

  const courseAttempts = attempts.filter((a) => a.course_id === courseId);

  const handleCourseChange = (nextCourseId: string) => {
    setCourseId(nextCourseId);
    const nextCourse = courses.find((c) => c.id === nextCourseId);
    if (nextCourse?.has_groups === false) {
      setGroups([1]);
    }
    setCompRemovals({});
    setElectiveChoices({});
    setAttemptId("");
    setError(null);
  };

  const toggleGroup = (g: 1 | 2) => {
    setGroups((prev) =>
      prev.includes(g) ? prev.filter((item) => item !== g) : [...prev, g].sort()
    );
    setError(null);
  };

  const selectElectiveOption = (slot: ElectiveSlotRow, opt: PaperRow) => {
    const existing = electiveChoices[slot.id]?.paper_id;
    // Warn before changing an already chosen elective in settings mode!
    if (mode === "settings" && existing && existing !== opt.id) {
      setPendingElectiveSwitch({
        slotId: slot.id,
        slotLabel: slot.label,
        nextPaperId: opt.id,
        nextLabel: `${opt.code} — ${opt.title}`,
      });
      return;
    }

    setElectiveChoices((prev) => ({
      ...prev,
      [slot.id]: { paper_id: opt.id, reason: null },
    }));
    setError(null);
  };

  const removeElectiveSlot = (slotId: string, reason: RemovalReason) => {
    setElectiveChoices((prev) => ({
      ...prev,
      [slotId]: { paper_id: null, reason },
    }));
    setError(null);
  };

  const validateStep = (targetStep: number): string | null => {
    if (targetStep >= 2 && !courseId) return "Choose a course first.";
    if (targetStep >= 2 && !isSelectedCourseReady) {
      return "This course is coming soon (needs published papers, chapters, and an upcoming exam attempt).";
    }
    if (hasGroups && targetStep >= 3 && groups.length === 0) {
      return "Choose Group 1, Group 2, or both.";
    }
    if (targetStep >= 5) {
      for (const slot of courseSlots) {
        const pubOptions = papers.filter(
          (p) => p.slot_id === slot.id && p.paper_type === "elective"
        );
        if (pubOptions.length > 0) {
          const choice = electiveChoices[slot.id];
          const optionStillPublished =
            choice?.paper_id &&
            pubOptions.some((o) => o.id === choice.paper_id);
          if (!optionStillPublished && !choice?.reason) {
            return `Pick one option for Paper ${slot.paper_number} (${slot.label}) or mark it removed with a reason.`;
          }
        }
      }
    }
    return null;
  };

  const goToStep = (next: number) => {
    const resolved = !hasGroups && next === 2 ? (step < 2 ? 3 : 1) : next;
    if (resolved > step) {
      const msg = validateStep(resolved);
      if (msg) {
        setError(msg);
        return;
      }
    }
    setError(null);
    setStep(resolved);
  };

  const handleSave = () => {
    const msg = validateStep(5);
    if (msg) {
      setError(msg);
      return;
    }

    setError(null);
    setSavedNotice(null);

    const compulsoryRemovalList = compulsoryPapers
      .filter((p) => compRemovals[p.id])
      .map((p) => ({ paper_id: p.id, reason: compRemovals[p.id] }));

    const electiveChoiceList: {
      slot_id: string;
      paper_id: string | null;
      reason: RemovalReason | null;
    }[] = [];

    for (const slot of courseSlots) {
      const pubOptions = papers.filter((p) => p.slot_id === slot.id);
      const choice = electiveChoices[slot.id];
      if (!choice) continue;
      if (choice.paper_id && pubOptions.some((o) => o.id === choice.paper_id)) {
        electiveChoiceList.push({
          slot_id: slot.id,
          paper_id: choice.paper_id,
          reason: null,
        });
      } else if (choice.reason) {
        electiveChoiceList.push({
          slot_id: slot.id,
          paper_id: null,
          reason: choice.reason,
        });
      }
    }

    startTransition(async () => {
      const res = await saveStudentSubjectsAction({
        fullName,
        courseId,
        groups: effectiveGroups,
        attemptId: attemptId || null,
        dailyHours,
        compulsoryRemovals: compulsoryRemovalList,
        electiveChoices: electiveChoiceList,
      });

      if (res.error) {
        setError(res.error);
        return;
      }

      if (mode === "onboarding") {
        router.push("/dashboard");
        router.refresh();
      } else {
        setSavedNotice("Subjects saved cleanly. Your dashboard is updated.");
        router.refresh();
      }
    });
  };

  const activeCompCount = compulsoryPapers.filter((p) => !compRemovals[p.id]).length;
  const activeElectiveCount = courseSlots.filter((s) => {
    const ch = electiveChoices[s.id];
    return ch?.paper_id && papers.some((p) => p.id === ch.paper_id);
  }).length;
  const totalActiveCount = activeCompCount + activeElectiveCount;

  return (
    <div className="space-y-6">
      {unpublishedElectives.length > 0 && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-border bg-accent-soft p-4 text-sm text-ink"
        >
          <AlertTriangle
            className="mt-0.5 h-5 w-5 shrink-0 text-accent-text"
            aria-hidden="true"
          />
          <div className="space-y-1">
            <p className="font-semibold">
              A chosen elective is no longer published
            </p>
            <p className="text-ink-muted leading-relaxed">
              Your previous selection data is kept for{" "}
              <strong>
                {unpublishedElectives
                  .map((s) => `${s.slot_label} (Group ${s.group_number})`)
                  .join(", ")}
              </strong>
              . Please pick a currently published option or mark a removal
              reason in Step 4.
            </p>
          </div>
        </div>
      )}

      {/* Step indicator */}
      <ol
        aria-label="Setup steps"
        className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-surface p-2"
      >
        {visibleSteps.map((s, idx) => {
          const active = s.id === step;
          const done = s.id < step;
          return (
            <li key={s.id} className="flex-1 min-w-[60px]">
              <button
                type="button"
                onClick={() => goToStep(s.id)}
                className={`flex w-full items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? "bg-primary text-white"
                    : done
                    ? "bg-success-soft text-success-text"
                    : "text-ink-muted hover:bg-surface-muted"
                }`}
              >
                <span className="tabular-nums">{idx + 1}</span>
                <span className="hidden sm:inline">{s.title}</span>
              </button>
            </li>
          );
        })}
      </ol>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-border bg-danger-soft px-4 py-3 text-sm font-medium text-ink"
        >
          {error}
        </div>
      )}

      {savedNotice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-2xl border border-border bg-success-soft px-4 py-3 text-sm font-semibold text-success-text"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{savedNotice}</span>
        </div>
      )}

      <div className="rounded-3xl border border-border bg-surface p-5 sm:p-8 space-y-6">
        {/* STEP 1: Course */}
        {step === 1 && (
          <div className="space-y-5">
            <div className="space-y-1">
              <h2 className="text-xl font-bold text-ink">
                1. Choose your course
              </h2>
              <p className="text-sm text-ink-muted">
                Enter your name and pick the CS level you are preparing for.
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="full_name"
                className="block text-sm font-semibold text-ink"
              >
                Your name
              </label>
              <input
                id="full_name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="How should we greet you?"
                className="h-11 w-full rounded-xl border border-border-strong bg-bg px-3.5 text-sm text-ink placeholder:text-ink-muted/70"
              />
            </div>

            {courses.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border bg-bg p-4 text-sm text-ink-muted">
                No published courses available yet.
              </p>
            ) : (
              <>
                <div className="grid gap-3 sm:grid-cols-3">
                  {courses.map((course) => {
                    const active = course.id === courseId;
                    const ready = readySet.has(course.id);
                    return (
                      <label
                        key={course.id}
                        className={`flex flex-col gap-1.5 rounded-2xl border p-4 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary-text ${
                          ready ? "cursor-pointer" : "cursor-not-allowed opacity-70"
                        } ${
                          active && ready
                            ? "border-primary bg-primary-soft/60"
                            : "border-border bg-bg hover:border-border-strong"
                        }`}
                      >
                        <input
                          type="radio"
                          name="course_id"
                          value={course.id}
                          disabled={!ready}
                          checked={active && ready}
                          onChange={() => handleCourseChange(course.id)}
                          className="sr-only"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-ink-muted">
                            {course.stage_label}
                          </span>
                          {!ready && (
                            <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-accent-text">
                              Coming soon
                            </span>
                          )}
                        </div>
                        <span className="font-display text-lg font-bold text-ink">
                          {course.short_name}
                        </span>
                      </label>
                    );
                  })}
                </div>
                {readyCourseIds.length === 0 && (
                  <p className="rounded-xl border border-border bg-accent-soft px-4 py-3 text-xs font-medium text-ink">
                    All courses are currently coming soon. Onboarding unlocks as
                    soon as a course has published papers, chapters, and an
                    upcoming exam attempt.
                  </p>
                )}
              </>
            )}
          </div>
        )}

        {/* STEP 2: Groups */}
        {step === 2 && (
          <div className="space-y-5">
            <div className="space-y-1">
              <h2 className="text-xl font-bold text-ink">
                2. Choose your group(s)
              </h2>
              <p className="text-sm text-ink-muted">
                Pick Group 1, Group 2, or both. You can add or remove groups
                later without losing progress.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {([1, 2] as const).map((g) => {
                const active = groups.includes(g);
                const count = papers.filter(
                  (p) => p.course_id === courseId && p.group_number === g
                ).length;
                return (
                  <label
                    key={g}
                    className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-5 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary-text ${
                      active
                        ? "border-primary bg-primary-soft/60"
                        : "border-border bg-bg hover:border-border-strong"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={active}
                      onChange={() => toggleGroup(g)}
                      className="mt-0.5 h-4 w-4 accent-primary"
                    />
                    <div className="space-y-0.5">
                      <span className="font-display text-lg font-bold text-ink block">
                        Group {g}
                      </span>
                      <span className="text-xs text-ink-muted tabular-nums">
                        {count} published {count === 1 ? "paper" : "papers"}
                      </span>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 3: Compulsory papers */}
        {step === 3 && (
          <div className="space-y-5">
            <div className="space-y-1">
              <h2 className="text-xl font-bold text-ink">
                {hasGroups ? "3. Compulsory papers" : "2. Subjects"}
              </h2>
              <p className="text-sm text-ink-muted">
                {hasGroups
                  ? "Compulsory papers are preselected. Remove any paper with a reason—progress is kept and you can restore it anytime."
                  : "Subjects are preselected. Remove any subject with a reason—progress is kept and you can restore it anytime."}
              </p>
            </div>

            {compulsoryPapers.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border bg-bg p-5 text-sm text-ink-muted">
                No published compulsory papers for the selected group(s) yet.
                Continue to the next step.
              </p>
            ) : (
              <ul className="space-y-3">
                {compulsoryPapers.map((paper) => {
                  const reason = compRemovals[paper.id];
                  const removed = Boolean(reason);
                  return (
                    <li
                      key={paper.id}
                      className={`rounded-2xl border p-4 space-y-3 ${
                        removed
                          ? "border-border bg-surface-muted/60"
                          : "border-primary/40 bg-bg"
                      }`}
                    >
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <div className="space-y-0.5">
                          <p className="text-xs font-semibold text-ink-muted">
                            {hasGroups
                              ? `Group ${paper.group_number} · Paper ${paper.code}`
                              : `Paper ${paper.code}`}
                          </p>
                          <p
                            className={`text-sm font-bold ${
                              removed ? "text-ink-muted line-through" : "text-ink"
                            }`}
                          >
                            {paper.title}
                          </p>
                        </div>
                        {removed ? (
                          <button
                            type="button"
                            onClick={() => {
                              setCompRemovals((prev) => {
                                const next = { ...prev };
                                delete next[paper.id];
                                return next;
                              });
                            }}
                            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-border-strong bg-surface px-3 text-xs font-semibold text-ink hover:bg-surface-muted cursor-pointer"
                          >
                            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                            Restore
                          </button>
                        ) : (
                          <span className="inline-flex shrink-0 items-center rounded-full bg-success-soft px-2.5 py-0.5 text-xs font-semibold text-success-text">
                            Active
                          </span>
                        )}
                      </div>

                      {!removed ? (
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="text-ink-muted font-medium">
                            Remove as:
                          </span>
                          {REASONS.map((r) => (
                            <button
                              key={r.value}
                              type="button"
                              onClick={() =>
                                setCompRemovals((prev) => ({
                                  ...prev,
                                  [paper.id]: r.value,
                                }))
                              }
                              className="rounded-lg border border-border bg-surface px-2.5 py-1 font-semibold text-ink-muted hover:border-border-strong hover:text-ink cursor-pointer"
                            >
                              {r.label}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs font-semibold text-accent-text">
                          Removed: {REASON_LABELS[reason]}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {/* STEP 4: Electives */}
        {step === 4 && (
          <div className="space-y-5">
            <div className="space-y-1">
              <h2 className="text-xl font-bold text-ink">
                4. Elective papers
              </h2>
              <p className="text-sm text-ink-muted">
                Pick exactly one option per elective slot, or remove the slot
                with a reason.
              </p>
            </div>

            {courseSlots.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border bg-bg p-5 text-sm text-ink-muted">
                No elective slots for the selected group(s). Continue to
                Summary.
              </p>
            ) : (
              courseSlots.map((slot) => {
                const options = papers
                  .filter(
                    (p) => p.slot_id === slot.id && p.paper_type === "elective"
                  )
                  .sort(
                    (a, b) => (a.option_number ?? 0) - (b.option_number ?? 0)
                  );
                const choice = electiveChoices[slot.id];

                return (
                  <fieldset
                    key={slot.id}
                    className="space-y-3 rounded-2xl border border-border bg-bg p-4 sm:p-5"
                  >
                    <legend className="text-sm font-bold text-ink">
                      {hasGroups ? `Group ${slot.group_number} · ` : ""}Paper {slot.paper_number} (
                      {slot.label})
                    </legend>

                    {options.length === 0 ? (
                      <p className="text-xs text-ink-muted">
                        No published options added for this slot yet.
                      </p>
                    ) : (
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        {options.map((opt) => {
                          const selected = choice?.paper_id === opt.id;
                          return (
                            <label
                              key={opt.id}
                              className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-sm transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary-text ${
                                selected
                                  ? "border-primary bg-primary-soft/60"
                                  : "border-border bg-surface hover:border-border-strong"
                              }`}
                            >
                              <input
                                type="radio"
                                name={`slot-${slot.id}`}
                                checked={selected}
                                onChange={() => selectElectiveOption(slot, opt)}
                                className="mt-0.5 h-4 w-4 accent-primary"
                              />
                              <div className="space-y-0.5">
                                <span className="font-mono text-xs font-bold text-primary-text block">
                                  {opt.code}
                                </span>
                                <span className="font-medium text-ink leading-snug block">
                                  {opt.title}
                                </span>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border text-xs">
                      <span className="font-medium text-ink-muted">
                        Or remove this paper as:
                      </span>
                      {REASONS.map((r) => {
                        const active = choice?.reason === r.value;
                        return (
                          <button
                            key={r.value}
                            type="button"
                            onClick={() => removeElectiveSlot(slot.id, r.value)}
                            className={`rounded-lg border px-2.5 py-1 font-semibold cursor-pointer ${
                              active
                                ? "border-accent bg-accent-soft text-accent-text"
                                : "border-border bg-surface text-ink-muted hover:text-ink"
                            }`}
                          >
                            {r.label}
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>
                );
              })
            )}
          </div>
        )}

        {/* STEP 5: Attempt, Daily Hours & Summary */}
        {step === 5 && (
          <div className="space-y-6">
            <div className="space-y-1">
              <h2 className="text-xl font-bold text-ink">
                5. Attempt, daily hours &amp; review
              </h2>
              <p className="text-sm text-ink-muted">
                Review your selection before saving. Only active papers count
                toward your daily study target.
              </p>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="attempt_id"
                  className="block text-sm font-semibold text-ink"
                >
                  Target exam attempt
                </label>
                {courseAttempts.length === 0 ? (
                  <p className="rounded-xl border border-border bg-bg px-3.5 py-2.5 text-xs text-ink-muted">
                    No exam attempts published for this course yet.
                  </p>
                ) : (
                  <select
                    id="attempt_id"
                    value={attemptId}
                    onChange={(e) => setAttemptId(e.target.value)}
                    className="h-11 w-full rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink"
                  >
                    <option value="">Select attempt (optional)</option>
                    {courseAttempts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.label} ({a.exam_start_date})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between">
                  <label
                    htmlFor="daily_hours"
                    className="text-sm font-semibold text-ink"
                  >
                    Daily study hours
                  </label>
                  <span className="font-display text-lg font-bold tabular-nums text-primary-text">
                    {dailyHours} hrs
                  </span>
                </div>
                <input
                  id="daily_hours"
                  type="range"
                  min={0.5}
                  max={16}
                  step={0.5}
                  value={dailyHours}
                  onChange={(e) => setDailyHours(Number(e.target.value))}
                  className="cs-slider"
                  style={
                    {
                      "--slider-progress": `${((dailyHours - 0.5) / 15.5) * 100}%`,
                    } as React.CSSProperties
                  }
                />
              </div>
            </div>

            {/* Summary box */}
            <div className="rounded-2xl border border-border bg-bg p-5 space-y-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold text-ink">
                  {selectedCourse?.name ?? "Course"}
                </p>
                <span className="text-xs font-semibold text-primary-text tabular-nums">
                  {totalActiveCount} active{" "}
                  {totalActiveCount === 1 ? "paper" : "papers"}
                </span>
              </div>
              <p className="text-xs text-ink-muted">
                Groups: <strong>{groups.map((g) => `Group ${g}`).join(", ")}</strong>
                {attemptId &&
                  ` · Attempt: ${
                    courseAttempts.find((a) => a.id === attemptId)?.label ?? ""
                  }`}
                {` · ${dailyHours} hrs/day`}
              </p>

              <ul className="space-y-1.5 border-t border-border pt-3 text-xs">
                {compulsoryPapers.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2">
                    <span
                      className={
                        compRemovals[p.id] ? "text-ink-muted line-through" : "text-ink"
                      }
                    >
                      <strong>{p.code}</strong> · {p.title}
                    </span>
                    <span className="shrink-0 font-semibold">
                      {compRemovals[p.id] ? (
                        <span className="text-accent-text">
                          {REASON_LABELS[compRemovals[p.id]]}
                        </span>
                      ) : (
                        <span className="text-success-text">Active</span>
                      )}
                    </span>
                  </li>
                ))}
                {courseSlots.map((slot) => {
                  const choice = electiveChoices[slot.id];
                  const chosen = papers.find((p) => p.id === choice?.paper_id);
                  return (
                    <li
                      key={slot.id}
                      className="flex items-center justify-between gap-2"
                    >
                      <span
                        className={
                          chosen ? "text-ink" : "text-ink-muted line-through"
                        }
                      >
                        <strong>
                          {chosen ? chosen.code : `Paper ${slot.paper_number}`}
                        </strong>{" "}
                        · {chosen ? chosen.title : slot.label}
                      </span>
                      <span className="shrink-0 font-semibold">
                        {chosen ? (
                          <span className="text-success-text">Active</span>
                        ) : choice?.reason ? (
                          <span className="text-accent-text">
                            {REASON_LABELS[choice.reason]}
                          </span>
                        ) : (
                          <span className="text-ink-muted">No options yet</span>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        )}

        {/* Navigation buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
          <button
            type="button"
            disabled={step === 1 || isPending}
            onClick={() => goToStep(step - 1)}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border-strong bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-muted disabled:opacity-40 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back
          </button>

          {step < 5 ? (
            <button
              type="button"
              disabled={step === 1 && !isSelectedCourseReady}
              onClick={() => goToStep(step + 1)}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-primary px-5 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              Next
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              disabled={isPending || courses.length === 0 || !isSelectedCourseReady}
              onClick={handleSave}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-6 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-60 cursor-pointer"
            >
              {isPending && (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              )}
              {mode === "onboarding" ? "Save plan & open dashboard" : "Save changes"}
            </button>
          )}
        </div>
      </div>

      {/* Warning modal before switching an already chosen elective */}
      {pendingElectiveSwitch && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="switch-elective-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-md rounded-3xl border border-border bg-surface p-6 shadow-xl space-y-4">
            <div className="flex items-start gap-3">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="space-y-1">
                <h3
                  id="switch-elective-title"
                  className="text-lg font-bold text-ink"
                >
                  Change {pendingElectiveSwitch.slotLabel}?
                </h3>
                <p className="text-sm leading-relaxed text-ink-muted">
                  Switching to <strong>{pendingElectiveSwitch.nextLabel}</strong>{" "}
                  will mark your previous option inactive. Your saved progress
                  for it will <strong>not</strong> be deleted and returns if you
                  switch back.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPendingElectiveSwitch(null)}
                className="h-10 rounded-xl border border-border-strong bg-surface px-4 text-sm font-semibold text-ink cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setElectiveChoices((prev) => ({
                    ...prev,
                    [pendingElectiveSwitch.slotId]: {
                      paper_id: pendingElectiveSwitch.nextPaperId,
                      reason: null,
                    },
                  }));
                  setPendingElectiveSwitch(null);
                }}
                className="h-10 rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover cursor-pointer"
              >
                Switch elective
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
