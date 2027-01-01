import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import {
  Badge,
  Container,
  PageHeader,
} from "@/components/ui/Primitives";
import { CourseIcon } from "@/components/CourseIcon";
import { getCachedDetailedCoverage } from "@/lib/supabase/publicCache";
import { getPublishedCourses } from "@/lib/supabase/queries";

export const metadata: Metadata = {
  title: "Courses",
  description:
    "Explore the published Company Secretary exam levels on CS Path: CSEET, Executive, and Professional.",
  alternates: { canonical: "/courses" },
};

export default async function CoursesPage() {
  const [{ courses, tableReady }, coverage] = await Promise.all([
    getPublishedCourses(),
    getCachedDetailedCoverage(),
  ]);

  return (
    <>
      <PageHeader
        eyebrow="CS exam levels"
        title="Three levels of the CS journey."
        description="Only published courses and papers appear here. Syllabus details are being added and verified against official ICSI publications."
      />

      <Container className="py-12 md:py-16 space-y-8">
        {courses.length === 0 ? (
          <div className="rounded-3xl border border-border bg-surface p-8 text-center space-y-2">
            <p className="text-lg font-bold text-ink">Syllabus being added</p>
            <p className="text-sm text-ink-muted">
              {tableReady
                ? "No courses are published yet."
                : "Course data will appear once the database migrations and seed script are applied."}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border overflow-hidden rounded-3xl border border-border bg-surface">
            {courses.map((course, idx) => (
              <article
                key={course.id}
                className="flex flex-col gap-6 p-6 sm:p-8 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="space-y-3 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-primary-soft text-primary-text">
                      <CourseIcon slug={course.slug} className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted tabular-nums">
                        Level 0{idx + 1} · {course.stage_label}
                      </p>
                      <h2 className="text-2xl font-bold text-ink">
                        {course.name}
                      </h2>
                    </div>
                  </div>
                  <p className="text-sm leading-relaxed text-ink-muted sm:text-base">
                    {course.summary}
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Badge tone="neutral">{course.stage_label}</Badge>
                    {(() => {
                      const stats = coverage.byCourse[course.id];
                      const parts: string[] = [];
                      if (stats?.notes) {
                        parts.push(`${stats.notes} ${stats.notes === 1 ? "note" : "notes"}`);
                      }
                      if (stats?.questions) {
                        parts.push(`${stats.questions} ${stats.questions === 1 ? "Q" : "Qs"}`);
                      }
                      if (stats?.lectures) {
                        parts.push(`${stats.lectures} ${stats.lectures === 1 ? "lecture" : "lectures"}`);
                      }
                      if (stats?.formats) {
                        parts.push(`${stats.formats} ${stats.formats === 1 ? "format" : "formats"}`);
                      }
                      return parts.length > 0 ? (
                        <Badge tone="success">{parts.join(" · ")}</Badge>
                      ) : (
                        <Badge tone="neutral">Syllabus only</Badge>
                      );
                    })()}
                  </div>
                </div>

                <Link
                  href={`/courses/${course.slug}`}
                  className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-primary-hover"
                >
                  Open {course.short_name}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </article>
            ))}
          </div>
        )}
      </Container>
    </>
  );
}
