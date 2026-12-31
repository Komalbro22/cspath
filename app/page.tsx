import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BookMarked,
  CalendarClock,
  CheckCircle2,
  FileCheck2,
  Repeat,
  ShieldCheck,
  Upload,
  Users,
} from "lucide-react";
import { Badge, ButtonLink, Container } from "@/components/ui/Primitives";
import { HeroPreview } from "@/components/HeroPreview";
import { StudyPathSection } from "@/components/StudyPathRail";
import { TargetCalculator } from "@/components/TargetCalculator";
import { FaqAccordion } from "@/components/FaqAccordion";
import { CourseIcon } from "@/components/CourseIcon";
import { getPublishedCourses } from "@/lib/supabase/queries";
import { FAQ_ITEMS } from "@/data/faq";

const FALLBACK_LEVELS = [
  {
    slug: "cseet",
    order: 1,
    short_name: "CSEET",
    stage_label: "Entry level",
    summary:
      "The entrance stage before CS Executive. Planned support covers paper checklists, weighted study hours, and revision spacing.",
  },
  {
    slug: "executive",
    order: 2,
    short_name: "Executive",
    stage_label: "Intermediate level",
    summary:
      "Two groups bridging legal fundamentals and corporate practice. Planned to help balance law-heavy reading with practical revision.",
  },
  {
    slug: "professional",
    order: 3,
    short_name: "Professional",
    stage_label: "Final level",
    summary:
      "Final stage with governance, drafting, compliance, finance, restructuring, and two electives. Planned as the first fully filled syllabus.",
  },
];

export default async function HomePage() {
  const { courses: dbCourses } = await getPublishedCourses();
  const displayCourses =
    dbCourses.length > 0
      ? dbCourses.map((c, idx) => ({
          slug: c.slug,
          order: idx + 1,
          short_name: c.short_name,
          stage_label: c.stage_label,
          summary: c.summary,
        }))
      : FALLBACK_LEVELS;

  return (
    <>
      {/* 1 & 2. Hero */}
      <section className="relative border-b border-border overflow-x-clip">
        <div
          aria-hidden="true"
          className="pointer-events-none hero-paper-texture absolute inset-0 opacity-45"
        />
        <Container className="relative py-14 sm:py-18 lg:py-24">
          <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-10">
            <div className="space-y-6 lg:col-span-6">
              <Badge tone="accent">For Indian CS students</Badge>
              <h1 className="text-4xl font-bold tracking-tight text-ink sm:text-5xl lg:text-[3.5rem] lg:leading-[1.06]">
                Know what to study today.
              </h1>
              <p className="max-w-xl text-base leading-relaxed text-ink-muted sm:text-lg">
                Track chapters, lectures, and revision—and see if you are on
                course for your exam. Designed for CSEET, Executive, and
                Professional students.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <ButtonLink href="/#calculator" variant="primary">
                  Try the calculator
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </ButtonLink>
                <ButtonLink href="/courses" variant="secondary">
                  View courses
                </ButtonLink>
              </div>
              <p className="text-xs leading-relaxed text-ink-muted">
                Accounts, subject selection, and the daily target dashboard are
                live as published syllabi are added. Chapter tracking, quizzes,
                and community notes are coming next.
              </p>
            </div>

            <div className="lg:col-span-6">
              <HeroPreview />
            </div>
          </div>
        </Container>
      </section>

      {/* 3. The Path (four steps, single smooth line through icon centres) */}
      <StudyPathSection />

      {/* 4. Interactive Daily Target Demo */}
      <section
        id="calculator"
        aria-labelledby="calculator-heading"
        className="scroll-mt-20 border-y border-border bg-surface-muted/65 py-16 md:py-24"
      >
        <Container>
          <div className="mb-10 max-w-2xl space-y-3">
            <Badge tone="primary">Interactive calculator</Badge>
            <h2
              id="calculator-heading"
              className="text-3xl font-bold tracking-tight text-ink sm:text-4xl"
            >
              How many hours a day do you need?
            </h2>
            <p className="text-base text-ink-muted">
              Move the sliders to see how study hours, days remaining, and
              protected revision days shape your daily target. Revision days
              default to the smaller of 30 and 25% of days left until you adjust
              that slider yourself.
            </p>
          </div>
          <TargetCalculator />
        </Container>
      </section>

      {/* 5. Features — asymmetric bento layout */}
      <section
        id="features"
        aria-labelledby="features-heading"
        className="py-16 md:py-24"
      >
        <Container>
          <div className="mb-10 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary-text">
                Core features
              </p>
              <h2
                id="features-heading"
                className="text-3xl font-bold tracking-tight text-ink sm:text-4xl"
              >
                Built around finishing the syllabus calmly.
              </h2>
            </div>
            <Badge tone="neutral">Not live yet</Badge>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-12">
            {/* Wide feature 1: Daily target */}
            <article className="flex flex-col justify-between gap-6 rounded-3xl border border-border bg-surface p-6 sm:p-8 md:col-span-7">
              <div className="space-y-3">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-primary-soft text-primary-text">
                  <CalendarClock className="h-5 w-5" aria-hidden="true" />
                </span>
                <h3 className="text-2xl font-bold text-ink">
                  Adaptive daily target
                </h3>
                <p className="max-w-lg text-sm leading-relaxed text-ink-muted sm:text-base">
                  Recalculates each day using remaining effort hours and a
                  protected revision buffer—spreading missed work across all
                  remaining study days instead of dumping it on tomorrow.
                </p>
              </div>
              <div
                className="rounded-2xl border border-border bg-bg p-4 space-y-3"
                aria-hidden="true"
              >
                <div className="flex items-center justify-between text-xs font-semibold text-ink-muted">
                  <span>Example pace split (sample)</span>
                  <span className="text-success-text">Buffer protected</span>
                </div>
                <div className="flex h-3 w-full overflow-hidden rounded-full bg-surface-muted">
                  <div className="h-full w-3/4 bg-primary" />
                  <div className="h-full w-1/4 bg-accent" />
                </div>
                <div className="flex justify-between text-[11px] text-ink-muted">
                  <span>First reading days</span>
                  <span>Revision buffer</span>
                </div>
              </div>
            </article>

            {/* Feature 2: Spaced revision */}
            <article className="flex flex-col justify-between gap-6 rounded-3xl border border-border bg-surface-muted p-6 sm:p-8 md:col-span-5">
              <div className="space-y-3">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-accent-soft text-accent-text">
                  <Repeat className="h-5 w-5" aria-hidden="true" />
                </span>
                <h3 className="text-2xl font-bold text-ink">Spaced revision</h3>
                <p className="text-sm leading-relaxed text-ink-muted sm:text-base">
                  Revision is scheduled on days 1, 7 and 21 after completing a
                  chapter so key sections stay fresh.
                </p>
              </div>
              <ol
                className="flex items-center justify-between gap-2 rounded-2xl border border-border bg-surface px-4 py-3 text-xs font-semibold text-ink tabular-nums"
                aria-label="Revision on days 1, 7 and 21 after completing a chapter"
              >
                <li className="flex flex-col items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-full bg-primary" />
                  <span>Day 1</span>
                </li>
                <li className="h-px flex-1 bg-border" aria-hidden="true" />
                <li className="flex flex-col items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-full bg-accent" />
                  <span>Day 7</span>
                </li>
                <li className="h-px flex-1 bg-border" aria-hidden="true" />
                <li className="flex flex-col items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-full bg-success" />
                  <span>Day 21</span>
                </li>
              </ol>
            </article>

            {/* Feature 3: Mistake notebook */}
            <article className="space-y-3 rounded-3xl border border-border bg-surface p-6 md:col-span-4">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-danger-soft text-danger">
                <BookMarked className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="text-xl font-bold text-ink">Mistake notebook</h3>
              <p className="text-sm leading-relaxed text-ink-muted">
                Saves every wrong quiz answer automatically so you can
                re-practise weak points before exam week.
              </p>
            </article>

            {/* Feature 4: Effort-weighted progress */}
            <article className="space-y-3 rounded-3xl border border-border bg-surface p-6 md:col-span-4">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-success-soft text-success-text">
                <BarChart3 className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="text-xl font-bold text-ink">Honest progress</h3>
              <p className="text-sm leading-relaxed text-ink-muted">
                Weights chapters by effort hours rather than chapter count, with
                separate bars for first reading and revision.
              </p>
            </article>

            {/* Feature 5: Community notes */}
            <article className="space-y-3 rounded-3xl border border-border bg-surface p-6 md:col-span-4">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-primary-soft text-primary-text">
                <Users className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="text-xl font-bold text-ink">Community notes</h3>
              <p className="text-sm leading-relaxed text-ink-muted">
                Students can share original notes or credited links—reviewed by
                an admin before appearing with their name.
              </p>
            </article>
          </div>
        </Container>
      </section>

      {/* 6. Courses — stepped editorial rows */}
      <section
        id="courses"
        aria-labelledby="courses-heading"
        className="border-t border-border py-16 md:py-24"
      >
        <Container>
          <div className="mb-10 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary-text">
                All three CS levels
              </p>
              <h2
                id="courses-heading"
                className="text-3xl font-bold tracking-tight text-ink sm:text-4xl"
              >
                Choose your exam stage.
              </h2>
              <p className="text-base text-ink-muted">
                Explore groups and paper structures across CSEET, Executive, and
                Professional.
              </p>
            </div>
            <Link
              href="/courses"
              className="inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-primary-text hover:underline"
            >
              Compare all levels
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="divide-y divide-border overflow-hidden rounded-3xl border border-border bg-surface">
            {displayCourses.map((course) => (
              <Link
                key={course.slug}
                href={`/courses/${course.slug}`}
                className="group flex flex-col gap-4 p-6 transition-colors hover:bg-surface-muted/70 sm:flex-row sm:items-center sm:justify-between sm:p-8"
              >
                <div className="flex items-start gap-4">
                  <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-border bg-bg text-primary-text transition-colors group-hover:bg-primary group-hover:text-white group-hover:border-primary">
                    <CourseIcon slug={course.slug} className="h-5 w-5" />
                  </span>
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-xs font-bold tracking-wider text-ink-muted tabular-nums">
                        0{course.order}
                      </span>
                      <h3 className="text-xl font-bold text-ink sm:text-2xl">
                        {course.short_name}
                      </h3>
                      <Badge tone="neutral">{course.stage_label}</Badge>
                    </div>
                    <p className="max-w-xl text-sm leading-relaxed text-ink-muted">
                      {course.summary}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 flex-col items-start gap-1.5 pl-16 sm:items-end sm:pl-0">
                  <span className="text-xs font-semibold text-accent-text whitespace-nowrap">
                    Syllabus being added
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary-text whitespace-nowrap">
                    View papers
                    <ArrowRight
                      className="h-4 w-4 transition-transform group-hover:translate-x-1"
                      aria-hidden="true"
                    />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </Container>
      </section>

      {/* 7. Share your notes */}
      <section
        id="contribute"
        aria-labelledby="contribute-heading"
        className="border-y border-border bg-surface-muted/65 py-16 md:py-24"
      >
        <Container>
          <div className="max-w-2xl space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary-text">
              Contribution flow
            </p>
            <h2
              id="contribute-heading"
              className="text-3xl font-bold tracking-tight text-ink sm:text-4xl"
            >
              Share your notes, properly credited.
            </h2>
            <p className="text-base text-ink-muted">
              Every note or video link will be reviewed in three steps before
              appearing on the site.
            </p>
          </div>

          <ol className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
            <li className="rounded-3xl border border-border bg-surface p-6 space-y-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary-soft text-primary-text">
                  <Upload className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="font-display text-xs font-bold text-ink-muted">
                  01
                </span>
              </div>
              <h3 className="text-lg font-bold text-ink">Submit</h3>
              <p className="text-sm leading-relaxed text-ink-muted">
                Pick a chapter, upload your own PDF or link a permitted source,
                and confirm ownership.
              </p>
            </li>

            <li className="rounded-3xl border border-border bg-surface p-6 space-y-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="font-display text-xs font-bold text-ink-muted">
                  02
                </span>
              </div>
              <h3 className="text-lg font-bold text-ink">Admin review</h3>
              <p className="text-sm leading-relaxed text-ink-muted">
                Pending files will stay private while an admin checks source,
                accuracy, and duplicates.
              </p>
            </li>

            <li className="rounded-3xl border border-border bg-surface p-6 space-y-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-success-soft text-success-text">
                  <FileCheck2 className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="font-display text-xs font-bold text-ink-muted">
                  03
                </span>
              </div>
              <h3 className="text-lg font-bold text-ink">
                Published with your name
              </h3>
              <p className="text-sm leading-relaxed text-ink-muted">
                Approved resources will be listed under the chapter with credit
                to the contributor.
              </p>
            </li>
          </ol>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-5 py-4 text-sm text-ink-muted">
            <p className="flex items-center gap-2">
              <CheckCircle2
                className="h-4 w-4 shrink-0 text-success-text"
                aria-hidden="true"
              />
              <span>Reported items are hidden while we review them.</span>
            </p>
            <Link
              href="/copyright"
              className="font-semibold text-primary-text hover:underline"
            >
              Copyright &amp; takedown info
            </Link>
          </div>
        </Container>
      </section>

      {/* 8. FAQ */}
      <section
        id="faq"
        aria-labelledby="faq-heading"
        className="py-16 md:py-24"
      >
        <Container>
          <div className="mx-auto max-w-3xl space-y-8">
            <div className="space-y-3 text-center">
              <h2
                id="faq-heading"
                className="text-3xl font-bold tracking-tight text-ink sm:text-4xl"
              >
                Common questions
              </h2>
            </div>
            <FaqAccordion items={FAQ_ITEMS} />
          </div>
        </Container>
      </section>

      {/* Final CTA */}
      <section className="px-4 pb-16 sm:px-6 md:pb-24">
        <div className="mx-auto max-w-6xl rounded-[2rem] border border-border bg-cta-bg px-6 py-14 text-center text-cta-text sm:px-10 md:py-20">
          <div className="mx-auto max-w-2xl space-y-5">
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
              Follow the path as CS Path takes shape.
            </h2>
            <p className="text-base leading-relaxed text-cta-muted sm:text-lg">
              Test your daily study target above or browse the three CS exam
              levels.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <ButtonLink href="/#calculator" variant="inverted">
                Try the calculator
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </ButtonLink>
              <Link
                href="/courses"
                className="inline-flex h-11 items-center justify-center rounded-xl border border-white/25 px-5 text-sm font-semibold text-cta-text transition-colors hover:bg-white/10"
              >
                Browse courses
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
