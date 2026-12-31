"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { AdminActionForm } from "@/components/AdminActionForm";
import {
  ConfirmDeleteButton,
  MoveOrderButton,
  PublishSwitch,
} from "@/components/admin/AdminPrimitives";
import { AdminSearchInput } from "@/components/admin/BulkChapterHelper";
import {
  deleteCourseAction,
  swapOrderAction,
  toggleCoursePublishedAction,
  updateCourseAction,
} from "@/lib/supabase/adminActions";
import type { CourseRow } from "@/lib/supabase/types";

export function CoursesAdminClient({
  courses,
  paperCounts,
}: {
  courses: CourseRow[];
  paperCounts: Record<string, number>;
}) {
  const [query, setQuery] = useState("");
  const filtered = courses.filter((c) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.short_name.toLowerCase().includes(q) ||
      c.slug.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs font-semibold text-ink-muted tabular-nums">
          Showing {filtered.length} of {courses.length} courses
        </p>
        <AdminSearchInput
          value={query}
          onChange={setQuery}
          placeholder="Search courses..."
        />
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-3xl border border-border bg-surface p-8 text-center space-y-1">
          <p className="text-base font-bold text-ink">No matching courses</p>
          <p className="text-sm text-ink-muted">
            {courses.length === 0
              ? "Use the Add course form above to create your first CS level."
              : "Try a different search term."}
          </p>
        </div>
      ) : (
        filtered.map((course) => {
          const idx = courses.findIndex((c) => c.id === course.id);
          const prev = idx > 0 ? courses[idx - 1] : null;
          const next = idx < courses.length - 1 ? courses[idx + 1] : null;
          const pCount = paperCounts[course.id] ?? 0;

          return (
            <article
              key={course.id}
              className="rounded-3xl border border-border bg-surface p-5 sm:p-6 space-y-4"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-ink-muted">
                      #{idx + 1}
                    </span>
                    <h2 className="text-xl font-bold text-ink">{course.name}</h2>
                  </div>
                  <p className="text-xs text-ink-muted">
                    /{course.slug} · {course.stage_label} · {pCount}{" "}
                    {pCount === 1 ? "paper" : "papers"}
                    {course.has_groups === false ? " · Subjects only (no groups)" : ""}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <PublishSwitch
                    published={course.published}
                    label={`Toggle publish for ${course.name}`}
                    onToggle={(nextVal) =>
                      toggleCoursePublishedAction(course.id, nextVal)
                    }
                  />
                  <MoveOrderButton
                    direction="up"
                    disabled={!prev}
                    label={`Move ${course.name} up`}
                    onMove={() =>
                      swapOrderAction("courses", course.id, prev!.id)
                    }
                  />
                  <MoveOrderButton
                    direction="down"
                    disabled={!next}
                    label={`Move ${course.name} down`}
                    onMove={() =>
                      swapOrderAction("courses", course.id, next!.id)
                    }
                  />
                  <Link
                    href={`/admin/courses/${course.id}`}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-white hover:bg-primary-hover"
                  >
                    Open
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                  <ConfirmDeleteButton
                    itemName={course.name}
                    cascadeWarning={`Deleting this course will also delete ${pCount} paper(s), all elective slots, chapters, lectures, notes, and exam attempts under it. Blocked if any student has selected its papers—unpublish instead.`}
                    onConfirm={() => deleteCourseAction(course.id)}
                  />
                </div>
              </div>

              <details className="rounded-2xl border border-border bg-bg p-4">
                <summary className="cursor-pointer text-sm font-semibold text-ink">
                  Edit course details
                </summary>
                <div className="pt-4">
                  <AdminActionForm
                    key={course.updated_at}
                    action={updateCourseAction}
                    submitLabel="Save changes"
                  >
                    <input type="hidden" name="id" value={course.id} />
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <input
                        name="name"
                        defaultValue={course.name}
                        required
                        className="h-10 rounded-xl border border-border-strong bg-surface px-3 text-sm text-ink"
                      />
                      <input
                        name="short_name"
                        defaultValue={course.short_name}
                        required
                        className="h-10 rounded-xl border border-border-strong bg-surface px-3 text-sm text-ink"
                      />
                      <input
                        name="stage_label"
                        defaultValue={course.stage_label}
                        required
                        className="h-10 rounded-xl border border-border-strong bg-surface px-3 text-sm text-ink"
                      />
                      <input
                        name="slug"
                        defaultValue={course.slug}
                        required
                        className="h-10 rounded-xl border border-border-strong bg-surface px-3 text-sm text-ink"
                      />
                    </div>
                    <textarea
                      name="summary"
                      defaultValue={course.summary}
                      rows={2}
                      className="w-full rounded-xl border border-border-strong bg-surface px-3 py-2 text-sm text-ink"
                    />
                  </AdminActionForm>
                </div>
              </details>
            </article>
          );
        })
      )}
    </div>
  );
}
