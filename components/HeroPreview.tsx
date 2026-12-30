import { CheckCircle2, Circle, Clock, PlayCircle } from "lucide-react";

const SAMPLE_TASKS = [
  {
    id: "revise",
    title: "Revise: Corporate Governance",
    meta: "7-day check · 25 min",
    status: "done" as const,
  },
  {
    id: "watch",
    title: "Watch: Board Meetings (Part 2)",
    meta: "28 min remaining",
    status: "progress" as const,
  },
  {
    id: "quiz",
    title: "Practise: Chapter 7 quiz",
    meta: "10 sample questions",
    status: "next" as const,
  },
];

export function HeroPreview() {
  const progress = 64;
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - progress / 100);

  return (
    <div
      className="relative w-full rounded-3xl border border-border bg-surface p-5 sm:p-6 shadow-[0_18px_50px_-24px_rgba(20,33,61,0.18)]"
      aria-label="Sample study dashboard preview"
    >
      {/* Top header */}
      <div className="flex items-center justify-between gap-3 border-b border-border pb-4">
        <div className="min-w-0">
          <p className="text-xs font-medium text-ink-muted">
            Preview layout · Professional Group 1
          </p>
          <p className="font-display text-base font-bold text-ink truncate">
            Your exam roadmap
          </p>
        </div>
        <span className="inline-flex shrink-0 items-center rounded-full bg-accent-soft px-3 py-1 text-xs font-bold uppercase tracking-wide text-accent-text">
          Sample
        </span>
      </div>

      {/* Ring + key stats */}
      <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-[auto_1fr] sm:items-center">
        <div className="flex items-center justify-center">
          <div className="relative h-28 w-28">
            <svg
              viewBox="0 0 100 100"
              className="h-full w-full -rotate-90"
              role="img"
              aria-label="Sample progress: 64 percent of weighted effort hours completed"
            >
              <circle
                cx="50"
                cy="50"
                r={radius}
                fill="none"
                stroke="var(--surface-muted)"
                strokeWidth="10"
              />
              <circle
                cx="50"
                cy="50"
                r={radius}
                fill="none"
                stroke="var(--success)"
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={offset}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="font-display text-2xl font-bold tabular-nums text-ink">
                {progress}%
              </span>
              <span className="text-[11px] font-medium text-ink-muted">
                First read
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-border bg-bg p-3.5">
            <p className="text-xs text-ink-muted flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-primary-text" aria-hidden="true" />
              Days left
            </p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-ink">
              42
            </p>
          </div>
          <div className="rounded-2xl border border-border bg-bg p-3.5">
            <p className="text-xs text-ink-muted">Daily target</p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-ink">
              3.5<span className="ml-1 text-xs font-medium text-ink-muted">hrs</span>
            </p>
          </div>
          <div className="col-span-2 flex items-center justify-between gap-2 rounded-2xl bg-success-soft px-3.5 py-2.5 text-xs font-semibold text-success-text">
            <span>Status: On course for revision buffer</span>
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          </div>
        </div>
      </div>

      {/* Today's 3 tasks */}
      <div className="mt-5 space-y-2.5">
        <div className="flex items-center justify-between text-xs font-semibold text-ink-muted">
          <span>Today&apos;s 3 tasks</span>
          <span className="tabular-nums">1 of 3 done</span>
        </div>
        <ul className="space-y-2">
          {SAMPLE_TASKS.map((task) => (
            <li
              key={task.id}
              className={`flex items-center gap-3 rounded-2xl border px-3.5 py-2.5 ${
                task.status === "progress"
                  ? "border-primary/40 bg-primary-soft/50"
                  : "border-border bg-bg/70"
              }`}
            >
              {task.status === "done" && (
                <CheckCircle2
                  className="h-5 w-5 shrink-0 text-success-text"
                  aria-hidden="true"
                />
              )}
              {task.status === "progress" && (
                <PlayCircle
                  className="h-5 w-5 shrink-0 text-primary-text"
                  aria-hidden="true"
                />
              )}
              {task.status === "next" && (
                <Circle
                  className="h-5 w-5 shrink-0 text-ink-muted"
                  aria-hidden="true"
                />
              )}
              <div className="min-w-0 flex-1">
                <p
                  className={`truncate text-sm font-medium ${
                    task.status === "done"
                      ? "text-ink-muted line-through"
                      : "text-ink"
                  }`}
                >
                  {task.title}
                </p>
                <p className="text-xs text-ink-muted">{task.meta}</p>
              </div>
              {task.status === "progress" && (
                <span className="hidden sm:inline-flex shrink-0 rounded-full bg-surface px-2.5 py-0.5 text-[11px] font-semibold text-primary-text border border-border">
                  Next
                </span>
              )}
            </li>
          ))}
        </ul>
      </div>

      <p className="mt-4 text-center text-[11px] text-ink-muted">
        Illustrative sample layout.
      </p>
    </div>
  );
}
