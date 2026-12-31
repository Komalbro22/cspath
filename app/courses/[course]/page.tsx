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
import { getPublishedCourseWithPapers } from "@/lib/supabase/queries";
import type { PaperRow } from "@/lib/supabase/types";

export const dynamic = "force-dynamic";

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
  const { course, papers, chapterCounts, tableReady } =
    await getPublishedCourseWithPapers(slug);

  if (tableReady && !course) {
    notFound();
  }

  // Group published papers by group_name unless course disables groups (e.g. CSEET).
  const hasGroups = course?.has_groups !== false;
  let groups: [string, PaperRow[]][] = [];
  if (!hasGroups) {
    groups = papers.length > 0 ? [["Subjects", papers]] : [];
  } else {
    const groupMap = new Map<string, PaperRow[]>();
    for (const paper of papers) {
      const existing = groupMap.get(paper.group_name) ?? [];
      existing.push(paper);
      groupMap.set(paper.group_name, existing);
    }
    groups = Array.from(groupMap.entries());
  }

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
            {groups.map(([groupName, groupPapers]) => (
              <section
                key={groupName}
                aria-label={groupName}
                className="overflow-hidden rounded-3xl border border-border bg-surface"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-muted/60 px-6 py-4">
                  <h2 className="text-xl font-bold text-ink">{groupName}</h2>
                  <span className="text-xs font-semibold text-ink-muted tabular-nums">
                    {groupPapers.length}{" "}
                    {groupPapers.length === 1 ? "paper" : "papers"}
                  </span>
                </div>

                <ul className="divide-y divide-border">
                  {groupPapers.map((paper) => {
                    const count = chapterCounts[paper.id] ?? 0;
                    return (
                      <li
                        key={paper.id}
                        className="flex flex-col gap-3 px-6 py-5 sm:flex-row sm:items-start sm:justify-between"
                      >
                        <div className="flex items-start gap-3.5">
                          <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-bg border border-border text-ink-muted">
                            <BookOpen className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              {paper.code && (
                                <span className="text-xs font-semibold text-ink-muted">
                                  {paper.code}
                                </span>
                              )}
                              {paper.is_elective && (
                                <Badge tone="primary">Elective</Badge>
                              )}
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
                            ? `${count} published ${
                                count === 1 ? "chapter" : "chapters"
                              }`
                            : "Chapters coming soon"}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </Container>
    </>
  );
}
