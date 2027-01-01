import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BookOpen } from "lucide-react";
import {
  Badge,
  Container,
  DraftBanner,
  PageHeader,
} from "@/components/ui/Primitives";
import { getCachedDetailedCoverage } from "@/lib/supabase/publicCache";
import { getPublishedCourseWithPapers } from "@/lib/supabase/queries";
import type { PaperRow } from "@/lib/supabase/types";

type PageProps = {
  params: Promise<{ course: string }>;
};

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { course: slug } = await params;
  const { course } = await getPublishedCourseWithPapers(slug);
  if (!course) {
    return { title: "Course Syllabus" };
  }
  return {
    title: `${course.short_name} Syllabus`,
    description: `Published groups and papers for ${course.name}.`,
    alternates: { canonical: `/courses/${course.slug}` },
  };
}

export default async function CourseDetailPage({ params }: PageProps) {
  const { course: slug } = await params;
  const [{ course, papers, chapterCounts, tableReady }, coverage] =
    await Promise.all([
      getPublishedCourseWithPapers(slug),
      getCachedDetailedCoverage(),
    ]);

  if (tableReady && !course) {
    notFound();
  }

  // Group published papers by group_number unless course disables groups (e.g. CSEET).
  const hasGroups = course?.has_groups !== false;
  let groups: [string, PaperRow[]][] = [];
  if (!hasGroups) {
    groups = papers.length > 0 ? [["Subjects", papers]] : [];
  } else {
    const groupMap = new Map<number, PaperRow[]>();
    for (const paper of papers) {
      const existing = groupMap.get(paper.group_number) ?? [];
      existing.push(paper);
      groupMap.set(paper.group_number, existing);
    }
    groups = Array.from(groupMap.entries())
      .sort(([a], [b]) => a - b)
      .map(([num, list]) => [`Group ${num}`, list]);
  }

  const renderPaperRow = (paper: PaperRow) => {
    const count = chapterCounts[paper.id] ?? 0;
    const cov = coverage.byPaper[paper.id];
    const covParts: string[] = [];
    if (cov?.notes) covParts.push(`${cov.notes} ${cov.notes === 1 ? "note" : "notes"}`);
    if (cov?.questions) covParts.push(`${cov.questions} ${cov.questions === 1 ? "Q" : "Qs"}`);
    if (cov?.lectures) covParts.push(`${cov.lectures} ${cov.lectures === 1 ? "lecture" : "lectures"}`);
    if (cov?.formats) covParts.push(`${cov.formats} ${cov.formats === 1 ? "format" : "formats"}`);
    const hasStudyContent = covParts.length > 0;

    return (
      <li
        key={paper.id}
        className="flex flex-col gap-3 px-6 py-5 sm:flex-row sm:items-start sm:justify-between"
      >
        <div className="flex items-start gap-3.5 min-w-0">
          <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-bg border border-border text-ink-muted">
            <BookOpen className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {paper.code && (
                <span className="text-xs font-semibold text-ink-muted tabular-nums">
                  {paper.code}
                </span>
              )}
              {paper.is_elective && <Badge tone="primary">Elective</Badge>}
              {hasStudyContent ? (
                <Badge tone="success">{covParts.join(" · ")}</Badge>
              ) : count > 0 ? (
                <Badge tone="neutral">Syllabus only</Badge>
              ) : null}
            </div>
            <Link
              href={`/courses/${course?.slug ?? slug}/${paper.slug}`}
              className="text-base font-semibold text-ink hover:text-primary-text hover:underline"
            >
              {paper.title}
            </Link>
          </div>
        </div>
        <span className="shrink-0 pl-12 text-xs font-medium text-ink-muted sm:pl-0 sm:pt-1 tabular-nums">
          {count > 0
            ? `${count} published ${count === 1 ? "chapter" : "chapters"}`
            : "Chapters coming soon"}
        </span>
      </li>
    );
  };

  return (
    <>
      <PageHeader
        eyebrow={course?.stage_label ?? "Syllabus"}
        title={course?.name ?? slug.toUpperCase()}
        description={
          course?.summary ??
          "Syllabus details are being added and verified against official ICSI publications."
        }
      />

      <Container className="py-12 md:py-16 space-y-8">
        <div>
          <Link
            href="/courses"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary-text hover:underline"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            All courses
          </Link>
        </div>

        {groups.length === 0 ? (
          <DraftBanner title="Syllabus being added">
            No papers are published for this level yet. Exact paper names,
            codes, and elective options are verified against the official ICSI
            website before being published.
          </DraftBanner>
        ) : (
          <div className="space-y-8">
            {groups.map(([groupName, groupPapers]) => {
              const compulsory = groupPapers
                .filter((p) => !p.is_elective && p.paper_type !== "elective")
                .sort(
                  (a, b) =>
                    a.paper_number - b.paper_number || a.sort_order - b.sort_order
                );

              const slotMap = new Map<string, { paperNumber: number; options: PaperRow[] }>();
              for (const paper of groupPapers) {
                if (!paper.is_elective && paper.paper_type !== "elective") continue;
                const key = paper.slot_id ?? `paper-${paper.paper_number}`;
                const existing = slotMap.get(key) ?? {
                  paperNumber: paper.paper_number,
                  options: [],
                };
                existing.options.push(paper);
                slotMap.set(key, existing);
              }
              const electiveSlots = Array.from(slotMap.entries())
                .sort(([, a], [, b]) => a.paperNumber - b.paperNumber)
                .map(([key, val]) => ({
                  key,
                  paperNumber: val.paperNumber,
                  options: val.options.sort(
                    (a, b) =>
                      (a.option_number ?? 0) - (b.option_number ?? 0) ||
                      a.sort_order - b.sort_order
                  ),
                }));

              const compCount = compulsory.length;
              const elecSlotCount = electiveSlots.length;
              const elecLabel = `${elecSlotCount} ${
                elecSlotCount === 1 ? "elective" : "electives"
              }`;
              const groupSummary =
                compCount > 0 && elecSlotCount > 0
                  ? `${compCount} compulsory + ${elecLabel}`
                  : elecSlotCount > 0
                  ? elecLabel
                  : !hasGroups
                  ? `${compCount} ${compCount === 1 ? "subject" : "subjects"}`
                  : `${compCount} compulsory`;

              return (
                <section
                  key={groupName}
                  aria-label={groupName}
                  className="overflow-hidden rounded-3xl border border-border bg-surface"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-muted/60 px-6 py-4">
                    <h2 className="text-xl font-bold text-ink">{groupName}</h2>
                    <span className="rounded-full bg-surface border border-border px-3 py-1 text-xs font-semibold text-ink-muted tabular-nums">
                      {groupSummary}
                    </span>
                  </div>

                  {compulsory.length > 0 && (
                    <ul className="divide-y divide-border">
                      {compulsory.map(renderPaperRow)}
                    </ul>
                  )}

                  {electiveSlots.map((slot) => (
                    <div
                      key={slot.key}
                      className={compulsory.length > 0 ? "border-t border-border" : ""}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-primary-soft/35 px-6 py-3">
                        <h3 className="text-sm font-bold text-ink">
                          Choose one elective
                          {electiveSlots.length > 1 || slot.paperNumber
                            ? ` · Paper ${slot.paperNumber}`
                            : ""}
                        </h3>
                        <span className="text-xs font-semibold text-primary-text tabular-nums">
                          {slot.options.length}{" "}
                          {slot.options.length === 1 ? "option" : "options"}
                        </span>
                      </div>
                      <ul className="divide-y divide-border">
                        {slot.options.map(renderPaperRow)}
                      </ul>
                    </div>
                  ))}
                </section>
              );
            })}
          </div>
        )}
      </Container>
    </>
  );
}
