import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BookOpen, FileText } from "lucide-react";
import { Badge, Container } from "@/components/ui/Primitives";
import { formatISTDate } from "@/lib/date";
import { siteConfig } from "@/lib/siteConfig";
import {
  getCachedDetailedCoverage,
  getCachedNotesIndexData,
} from "@/lib/supabase/publicCache";

export const metadata: Metadata = {
  title: "Study Notes",
  description:
    "Browse published CS study notes across CSEET, Executive, and Professional papers, grouped by paper and ready to print on A4.",
  alternates: { canonical: `${siteConfig.url}/notes` },
  openGraph: {
    title: "Study Notes · CS Path",
    description:
      "Published Company Secretary study notes grouped by course and paper.",
    url: `${siteConfig.url}/notes`,
  },
};

export default async function NotesIndexPage() {
  const [{ courses, papers, chapters, studyNotes }, coverage] =
    await Promise.all([
      getCachedNotesIndexData(),
      getCachedDetailedCoverage(),
    ]);

  const courseById = new Map(courses.map((c) => [c.id, c]));
  const paperById = new Map(papers.map((p) => [p.id, p]));
  const chapterById = new Map(chapters.map((ch) => [ch.id, ch]));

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
        noteTitle: string;
        summary: string;
        updatedAt: string;
        href: string;
        sortOrder: number;
      }>;
    }
  >();

  for (const sn of studyNotes) {
    const ch = chapterById.get(sn.chapter_id);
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
      noteTitle: sn.title,
      summary: sn.summary,
      updatedAt: sn.updated_at,
      href: `/courses/${c.slug}/${p.slug}/${ch.slug}/notes`,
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
          <Badge tone="primary">Study notes</Badge>
          <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-4xl">
            Published study notes
          </h1>
          <p className="text-base text-ink-muted">
            Concise, printable A4 notes grouped by paper — free to read with no
            sign-in needed. Notes are being added chapter by chapter across all
            three CS levels.
          </p>
        </div>

        {coverage.readyPapers.length > 0 && (
          <div className="flex flex-col gap-3 rounded-2xl border border-border bg-surface-muted/60 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-ink-muted">
              <strong className="text-ink">Live now:</strong>{" "}
              {coverage.readyPapers
                .filter((p) => p.notes > 0)
                .map((p) => `${p.courseName} Paper ${p.paperCode} (${p.paperTitle})`)
                .join(", ") || `${coverage.readyPapers[0].courseName} Paper ${coverage.readyPapers[0].paperCode}`}
              {" "}· Other papers are currently syllabus-only while notes are being added.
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
              <FileText className="h-6 w-6" aria-hidden="true" />
            </span>
            <div className="space-y-1">
              <h2 className="text-xl font-bold text-ink">
                No study notes published yet
              </h2>
              <p className="mx-auto max-w-md text-sm text-ink-muted">
                Browse the courses to view chapters, official ICSI study
                material links, and downloadable PDFs while HTML study notes are
                being added.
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
                            {item.noteTitle}
                          </p>
                          {item.summary && (
                            <p className="text-sm text-ink-muted line-clamp-2">
                              {item.summary}
                            </p>
                          )}
                          <p className="text-xs text-ink-muted">
                            {item.chapterTitle} · Updated{" "}
                            {formatISTDate(item.updatedAt)}
                          </p>
                        </div>
                        <span className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-primary-text">
                          Read note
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
