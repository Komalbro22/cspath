"use client";

import { useEffect, useRef } from "react";
import { BookOpenCheck, CalendarRange, PenLine, RotateCcw } from "lucide-react";

const STEPS = [
  {
    number: "01",
    title: "Plan",
    description:
      "Pick your level, exam attempt, and daily hours to map out a calm study pace.",
    icon: CalendarRange,
    accent: "bg-primary-soft text-primary-text",
  },
  {
    number: "02",
    title: "Learn",
    description:
      "Follow chapters in order with linked lectures, notes, and effort-weighted progress.",
    icon: BookOpenCheck,
    accent: "bg-surface-muted text-ink",
  },
  {
    number: "03",
    title: "Practise",
    description:
      "Check understanding with chapter quizzes and collect tricky questions to revisit.",
    icon: PenLine,
    accent: "bg-accent-soft text-accent-text",
  },
  {
    number: "04",
    title: "Revise",
    description:
      "Bring finished chapters back on days 1, 7 and 21 after completing a chapter.",
    icon: RotateCcw,
    accent: "bg-success-soft text-success-text",
  },
];

/**
 * Four-step study loop:
 * - Desktop (lg+): all four icons aligned at the same height with one smooth
 *   horizontal line running through the centre of every icon.
 * - Mobile (< lg): one straight vertical line running through the centre of all
 *   four stacked icons, stopping cleanly at the fourth icon.
 * - Respects prefers-reduced-motion.
 */
export function StudyPathSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const desktopFillRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const mobileFillRefs = useRef<(HTMLSpanElement | null)[]>([]);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const applyProgress = (overall: number) => {
      const clampedOverall = Math.max(0, Math.min(1, overall));
      for (let i = 0; i < STEPS.length - 1; i++) {
        const seg = Math.max(0, Math.min(1, clampedOverall * 3 - i));
        const dEl = desktopFillRefs.current[i];
        const mEl = mobileFillRefs.current[i];
        if (dEl) dEl.style.transform = `scaleX(${seg.toFixed(3)})`;
        if (mEl) mEl.style.transform = `scaleY(${seg.toFixed(3)})`;
      }
    };

    if (prefersReduced) {
      applyProgress(1);
      return;
    }

    let rafId = 0;
    const update = () => {
      rafId = 0;
      const rect = section.getBoundingClientRect();
      const viewportH = window.innerHeight;
      const start = viewportH * 0.82;
      const end = viewportH * 0.28;
      const raw = (start - rect.top) / Math.max(1, start - end + rect.height * 0.35);
      applyProgress(raw);
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return (
    <section
      ref={sectionRef}
      id="path"
      aria-labelledby="path-heading"
      className="relative py-16 md:py-24"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="max-w-2xl space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary-text">
            The study loop
          </p>
          <h2
            id="path-heading"
            className="text-3xl font-bold tracking-tight text-ink sm:text-4xl"
          >
            One steady path from syllabus to exam day.
          </h2>
          <p className="text-base text-ink-muted">
            A four-step rhythm designed to keep first reading, practice, and
            revision in balance without overwhelming your day.
          </p>
        </div>

        <ol className="relative mt-12 grid grid-cols-1 gap-8 lg:grid-cols-4 lg:gap-6">
          {STEPS.map((step, index) => {
            const Icon = step.icon;
            const hasNext = index < STEPS.length - 1;
            return (
              <li
                key={step.number}
                className="relative flex items-start gap-4 lg:flex-col lg:items-start lg:gap-4"
              >
                {/* Desktop straight horizontal line through icon centres */}
                {hasNext && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none hidden lg:block absolute top-[23px] left-6 -right-12 h-[3px] rounded-full bg-border z-0 overflow-hidden"
                  >
                    <span
                      ref={(el) => {
                        desktopFillRefs.current[index] = el;
                      }}
                      className="block h-full w-full origin-left bg-primary"
                      style={{ transform: "scaleX(0)" }}
                    />
                  </span>
                )}

                {/* Mobile straight vertical line through icon centres */}
                {hasNext && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none lg:hidden absolute left-[22.5px] top-6 bottom-[calc(-2rem-24px)] w-[3px] rounded-full bg-border z-0 overflow-hidden"
                  >
                    <span
                      ref={(el) => {
                        mobileFillRefs.current[index] = el;
                      }}
                      className="block h-full w-full origin-top bg-primary"
                      style={{ transform: "scaleY(0)" }}
                    />
                  </span>
                )}

                <div className="relative z-10 flex shrink-0 items-center gap-3">
                  <span
                    className={`inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-border ring-4 ring-bg ${step.accent}`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="hidden lg:inline-flex rounded-full bg-bg px-2 py-0.5 font-display text-xs font-bold tracking-wider text-ink-muted tabular-nums">
                    STEP {step.number}
                  </span>
                </div>

                <div className="space-y-1.5 pt-0.5 lg:pt-0">
                  <span className="inline-flex lg:hidden font-display text-xs font-bold tracking-wider text-ink-muted tabular-nums">
                    STEP {step.number}
                  </span>
                  <h3 className="text-xl font-bold text-ink">{step.title}</h3>
                  <p className="text-sm leading-relaxed text-ink-muted">
                    {step.description}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
