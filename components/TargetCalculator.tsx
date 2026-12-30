"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, RotateCcw } from "lucide-react";
import {
  calculateDailyTarget,
  getDefaultRevisionDays,
} from "@/lib/calculator";

const INITIAL_HOURS = 360;
const INITIAL_DAYS = 150;

export function TargetCalculator() {
  const [hoursLeft, setHoursLeft] = useState(INITIAL_HOURS);
  const [daysLeft, setDaysLeft] = useState(INITIAL_DAYS);
  const [revisionDays, setRevisionDays] = useState(() =>
    getDefaultRevisionDays(INITIAL_DAYS)
  );
  const [revisionIsCustom, setRevisionIsCustom] = useState(false);

  const handleDaysChange = (nextDays: number) => {
    setDaysLeft(nextDays);
    if (!revisionIsCustom) {
      setRevisionDays(getDefaultRevisionDays(nextDays));
    }
  };

  const handleRevisionChange = (nextRevision: number) => {
    setRevisionIsCustom(true);
    setRevisionDays(nextRevision);
  };

  const handleResetRevision = () => {
    setRevisionIsCustom(false);
    setRevisionDays(getDefaultRevisionDays(daysLeft));
  };

  const result = calculateDailyTarget(hoursLeft, daysLeft, revisionDays);

  const totalBarDays = Math.max(daysLeft, revisionDays, 1);
  const studyBarPct =
    result.studyDays > 0 ? Math.round((result.studyDays / totalBarDays) * 100) : 0;
  const revisionBarPct = Math.min(
    100 - studyBarPct,
    Math.round((revisionDays / totalBarDays) * 100)
  );

  const hoursPct = ((hoursLeft - 10) / (600 - 10)) * 100;
  const daysPct = (daysLeft / 240) * 100;
  const revPct = (revisionDays / 90) * 100;

  return (
    <div className="grid gap-8 rounded-3xl border border-border bg-surface p-6 sm:p-8 lg:grid-cols-12 lg:gap-10">
      {/* Sliders */}
      <div className="space-y-7 lg:col-span-7">
        <div className="space-y-2">
          <div className="flex items-baseline justify-between gap-4">
            <label
              htmlFor="hours-left"
              className="text-sm font-semibold text-ink"
            >
              Study hours left
            </label>
            <output
              htmlFor="hours-left"
              className="font-display text-xl font-bold tabular-nums text-primary-text"
            >
              {hoursLeft} hrs
            </output>
          </div>
          <input
            id="hours-left"
            type="range"
            min={10}
            max={600}
            step={10}
            value={hoursLeft}
            aria-valuetext={`${hoursLeft} hours remaining`}
            onChange={(e) => setHoursLeft(Number(e.target.value))}
            className="cs-slider"
            style={{ "--slider-progress": `${hoursPct}%` } as React.CSSProperties}
          />
          <div className="flex justify-between text-xs text-ink-muted tabular-nums">
            <span>10 hrs</span>
            <span>600 hrs</span>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-baseline justify-between gap-4">
            <label
              htmlFor="days-left"
              className="text-sm font-semibold text-ink"
            >
              Days left until exam
            </label>
            <output
              htmlFor="days-left"
              className="font-display text-xl font-bold tabular-nums text-primary-text"
            >
              {daysLeft} {daysLeft === 1 ? "day" : "days"}
            </output>
          </div>
          <input
            id="days-left"
            type="range"
            min={0}
            max={240}
            step={1}
            value={daysLeft}
            aria-valuetext={`${daysLeft} days until exam`}
            onChange={(e) => handleDaysChange(Number(e.target.value))}
            className="cs-slider"
            style={{ "--slider-progress": `${daysPct}%` } as React.CSSProperties}
          />
          <div className="flex justify-between text-xs text-ink-muted tabular-nums">
            <span>0 days</span>
            <span>240 days</span>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="revision-days"
              className="text-sm font-semibold text-ink"
            >
              Revision days reserved
            </label>
            <div className="flex items-center gap-2">
              {revisionIsCustom ? (
                <button
                  type="button"
                  onClick={handleResetRevision}
                  className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-muted px-2.5 py-0.5 text-[11px] font-semibold text-ink-muted transition-colors hover:text-ink cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  Reset to auto
                </button>
              ) : (
                <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-accent-text">
                  Auto
                </span>
              )}
              <output
                htmlFor="revision-days"
                className="font-display text-xl font-bold tabular-nums text-accent-text"
              >
                {revisionDays} {revisionDays === 1 ? "day" : "days"}
              </output>
            </div>
          </div>
          <input
            id="revision-days"
            type="range"
            min={0}
            max={90}
            step={1}
            value={revisionDays}
            aria-valuetext={`${revisionDays} revision days reserved`}
            onChange={(e) => handleRevisionChange(Number(e.target.value))}
            className="cs-slider"
            style={
              {
                "--slider-progress": `${revPct}%`,
                "--slider-fill-color": "var(--accent)",
                "--slider-thumb-color": "var(--accent)",
              } as React.CSSProperties
            }
          />
          <div className="flex justify-between text-xs text-ink-muted tabular-nums">
            <span>0 days</span>
            <span>90 days</span>
          </div>
        </div>
      </div>

      {/* Live result */}
      <div className="flex flex-col justify-between gap-6 rounded-2xl border border-border bg-bg p-6 lg:col-span-5">
        <div className="space-y-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            Formula
          </p>
          <p className="rounded-xl border border-border bg-surface px-3.5 py-2.5 font-mono text-xs sm:text-sm text-ink tabular-nums">
            {hoursLeft} ÷ ({daysLeft} − {revisionDays}) ={" "}
            {result.dailyHours !== null
              ? `${result.dailyHours.toFixed(1)} hrs/day`
              : "—"}
          </p>

          <div aria-live="polite" aria-atomic="true" className="pt-2 space-y-2">
            {result.dailyHours !== null ? (
              <>
                <p className="text-sm font-medium text-ink-muted">
                  Daily study target
                </p>
                <p className="font-display text-5xl font-bold tracking-tight tabular-nums text-ink">
                  {result.dailyHours.toFixed(1)}
                  <span className="ml-2 text-lg font-medium text-ink-muted">
                    hrs / day
                  </span>
                </p>
              </>
            ) : (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-2xl border border-border bg-danger-soft p-4 text-sm"
              >
                <AlertTriangle
                  className="mt-0.5 h-5 w-5 shrink-0 text-danger"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <p className="font-semibold text-ink">{result.headline}</p>
                  <p className="text-ink-muted leading-relaxed">
                    {result.guidance}
                  </p>
                </div>
              </div>
            )}
          </div>

          {result.dailyHours !== null && (
            <div
              className={`flex items-start gap-2.5 rounded-xl px-3.5 py-3 text-sm ${
                result.status === "ok"
                  ? "bg-success-soft text-success-text"
                  : "bg-accent-soft text-accent-text"
              }`}
            >
              {result.status === "ok" ? (
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
              ) : (
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
              )}
              <p className="leading-snug font-medium">
                <span className="font-semibold">{result.headline}.</span>{" "}
                {result.guidance}
              </p>
            </div>
          )}
        </div>

        {/* Visual day split bar */}
        <div className="space-y-2.5 pt-2 border-t border-border">
          <div className="flex items-center justify-between text-xs font-medium text-ink-muted">
            <span>
              Study days:{" "}
              <strong className="text-ink tabular-nums">
                {result.studyDays}
              </strong>
            </span>
            <span>
              Revision:{" "}
              <strong className="text-ink tabular-nums">{revisionDays}</strong>
            </span>
          </div>
          <div
            className="flex h-3 w-full overflow-hidden rounded-full bg-surface-muted"
            aria-hidden="true"
          >
            {studyBarPct > 0 && (
              <div
                className="h-full bg-primary transition-all duration-200"
                style={{ width: `${studyBarPct}%` }}
              />
            )}
            {revisionBarPct > 0 && (
              <div
                className="h-full bg-accent transition-all duration-200"
                style={{ width: `${revisionBarPct}%` }}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
