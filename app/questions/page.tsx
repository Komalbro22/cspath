import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BookOpen, HelpCircle } from "lucide-react";
import { Badge, Container } from "@/components/ui/Primitives";
import { formatISTDate } from "@/lib/date";
import { siteConfig } from "@/lib/siteConfig";
import {
  getCachedDetailedCoverage,
  getCachedQuestionsIndexData,
} from "@/lib/supabase/publicCache";

export const metadata: Metadata = {
  title: "Practice Questions",
  description:
    "Browse published CS practice questions with hidden answers across CSEET, Executive, and Professional papers, grouped by paper.",
  alternates: { canonical: `${siteConfig.url}/questions` },
  openGraph: {
    title: "Practice Questions · CS Path",
    description:
      "Published Company Secretary practice questions grouped by course and paper.",
    url: `${siteConfig.url}/questions`,
  },
};

export default async function QuestionsIndexPage() {
  const [{ courses, papers, chapters, questions }, coverage] =
    await Promise.all([
      getCachedQuestionsIndexData(),
      getCachedDetailedCoverage(),
    ]);

  const courseById = new Map(courses.map((c) => [c.id, c]));
  const paperById = new Map(papers.map((p) => [p.id, p]));
  const chapterById = new Map(chapters.map((ch) => [ch.id, ch]));

  // Aggregate counts + latest updated_at per chapter.
  const chapterCounts = new Map<string, { count: number; latestAt: string }>();
  for (const q of questions) {
    const prev = chapterCounts.get(q.chapter_id);
    if (!prev) {
      chapterCounts.set(q.chapter_id, { count: 1, latestAt: q.updated_at });
    } else {
      chapterCounts.set(q.chapter_id, {
        count: prev.count + 1,
        latestAt: q.updated_at > prev.latestAt ? q.updated_at : prev.latestAt,
      });
    }
  }

  const grouped = new Map<
    string,
    {
      courseSlug: string;
      courseName: string;
      courseOrder: number;
      paperSlug: string;
      paperCode: string;
      paperTitle: string;
      paperOrder: number;
      items: Array<{
        chapterId: string;
        chapterTitle: string;
        count: number;
        latestAt: string;
        href: string;
        sortOrder: number;
      }>;
    }
  >();

  for (const [chapterId, stats] of chapterCounts.entries()) {
    const ch = chapterById.get(chapterId);
    if (!ch) continue;
    const p = paperById.get(ch.paper_id);
    if (!p) continue;
    const c = courseById.get(p.course_id);
    if (!c) continue;

    if (!grouped.has(p.id)) {
      grouped.set(p.id, {
        courseSlug: c.slug,
        courseName: c.short_name,
        courseOrder: c.sort_order,
        paperSlug: p.slug,
        paperCode: p.code,
        paperTitle: p.title,
        paperOrder: p.sort_order,
        items: [],
      });
    }

    grouped.get(p.id)!.items.push({
      chapterId: ch.id,
      chapterTitle: ch.title,
      count: stats.count,
      latestAt: stats.latestAt,
      href: `/courses/${c.slug}/${p.slug}/${ch.slug}/questions`,
      sortOrder: ch.sort_order,
    });
  }

  const paperGroups = Array.from(grouped.values())
    .sort((a, b) => a.courseOrder - b.courseOrder || a.paperOrder - b.paperOrder)
    .map((g) => ({
      ...g,
      items: g.items.sort((a, b) => a.sortOrder - b.sortOrder),
    }));

  return (
    <section className="py-12 md:py-18">
      <Container className="space-y-10">
        <div className="max-w-2xl space-y-3">
          <Badge tone="primary">Practice questions</Badge>
          <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-4xl">
            Published practice questions
          </h1>
          <p className="text-base text-ink-muted">
            Answers stay hidden until you click them, and printing automatically
            includes every answer. More levels and chapters are being added
            progressively.
          </p>
        </div>

        {coverage.readyPapers.length > 0 && (
          <div className="flex flex-col gap-3 rounded-2xl border border-border bg-surface-muted/60 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-ink-muted">
              <strong className="text-ink">Live now:</strong>{" "}
              {coverage.readyPapers
                .filter((p) => p.questions > 0)
                .map((p) => `${p.courseName} Paper ${p.paperCode} (${p.paperTitle})`)
                .join(", ") || `${coverage.readyPapers[0].courseName} Paper ${coverage.readyPapers[0].paperCode}`}
              {" "}· Other papers are currently syllabus-only while questions are being added.
            </p>
            <Link
              href={`/courses/${coverage.readyPapers[0].courseSlug}/${coverage.readyPapers[0].paperSlug}`}
              className="inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-primary-text hover:underline"
            >
              Start here
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        )}

        {paperGroups.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-border bg-surface p-8 text-center space-y-4">
            <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-soft text-primary-text">
              <HelpCircle className="h-6 w-6" aria-hidden="true" />
            </span>
            <div className="space-y-1">
              <h2 className="text-xl font-bold text-ink">
                No questions published yet
              </h2>
              <p className="mx-auto max-w-md text-sm text-ink-muted">
                Questions are being added chapter by chapter. Browse the courses
                to explore published papers and syllabus resources in the
                meantime.
              </p>
            </div>
            <Link
              href="/courses"
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-white hover:bg-primary-hover"
            >
              Browse courses
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <div className="space-y-8">
            {paperGroups.map((group) => (
              <section
                key={`${group.courseSlug}-${group.paperSlug}`}
                className="space-y-3"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="neutral">{group.courseName}</Badge>
                    <h2 className="text-xl font-bold text-ink">
                      Paper {group.paperCode}: {group.paperTitle}
                    </h2>
                  </div>
                  <Link
                    href={`/courses/${group.courseSlug}/${group.paperSlug}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary-text hover:underline"
                  >
                    <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    All chapters
                  </Link>
                </div>

                <ul className="divide-y divide-border overflow-hidden rounded-3xl border border-border bg-surface">
                  {group.items.map((item) => (
                    <li key={item.chapterId}>
                      <Link
                        href={item.href}
                        className="group flex flex-col gap-2 p-5 transition-colors hover:bg-surface-muted/70 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="space-y-1 min-w-0">
                          <p className="text-base font-bold text-ink group-hover:text-primary-text">
                            {item.chapterTitle}
                          </p>
                          <p className="text-xs text-ink-muted tabular-nums">
                            {item.count} {item.count === 1 ? "question" : "questions"} ·
                            Updated {formatISTDate(item.latestAt)}
                          </p>
                        </div>
                        <span className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-primary-text">
                          Practise
                          <ArrowRight
                            className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                            aria-hidden="true"
                          />
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </Container>
    </section>
  );
}
