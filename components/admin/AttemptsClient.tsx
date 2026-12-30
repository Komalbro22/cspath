"use client";

import { useState } from "react";
import { AdminActionForm } from "@/components/AdminActionForm";
import {
  ConfirmDeleteButton,
  PublishSwitch,
} from "@/components/admin/AdminPrimitives";
import { AdminSearchInput } from "@/components/admin/BulkChapterHelper";
import {
  deleteAttemptAction,
  toggleAttemptPublishedAction,
  updateAttemptAction,
} from "@/lib/supabase/adminActions";
import type { AttemptRow, CourseRow } from "@/lib/supabase/types";

export function AttemptsClient({
  courses,
  attempts,
}: {
  courses: CourseRow[];
  attempts: AttemptRow[];
}) {
  const [courseFilter, setCourseFilter] = useState("all");
  const [query, setQuery] = useState("");
  const courseById = new Map(courses.map((c) => [c.id, c]));

  const filtered = attempts.filter((a) => {
    if (courseFilter !== "all" && a.course_id !== courseFilter) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      a.label.toLowerCase().includes(q) ||
      a.exam_start_date.includes(q) ||
      (courseById.get(a.course_id)?.short_name.toLowerCase().includes(q) ?? false)
    );
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <select
          value={courseFilter}
          onChange={(e) => setCourseFilter(e.target.value)}
          aria-label="Filter attempts by course"
          className="h-10 rounded-xl border border-border-strong bg-surface px-3 text-sm text-ink"
        >
          <option value="all">All courses</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.short_name}
            </option>
          ))}
        </select>
        <AdminSearchInput
          value={query}
          onChange={setQuery}
          placeholder="Search attempts..."
        />
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-3xl border border-border bg-surface p-8 text-center space-y-1">
          <p className="text-base font-bold text-ink">No exam attempts found</p>
          <p className="text-sm text-ink-muted">
            Add an upcoming attempt above so students can see days left and daily
            targets.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((attempt) => {
            const course = courseById.get(attempt.course_id);
            return (
              <article
                key={attempt.id}
                className="rounded-2xl border border-border bg-surface p-5 space-y-3"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-0.5">
                    <p className="text-xs font-semibold text-ink-muted">
                      {course?.short_name ?? "Course"}
                    </p>
                    <h2 className="text-lg font-bold text-ink">
                      {attempt.label}
                    </h2>
                    <p className="font-mono text-xs text-ink-muted">
                      Starts {attempt.exam_start_date}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <PublishSwitch
                      published={attempt.published}
                      label={`Toggle publish for ${attempt.label}`}
                      onToggle={(val) =>
                        toggleAttemptPublishedAction(
                          attempt.id,
                          attempt.course_id,
                          val
                        )
                      }
                    />
                    <ConfirmDeleteButton
                      itemName={`${course?.short_name ?? ""} ${attempt.label}`}
                      cascadeWarning="Deleting this exam attempt removes it from any student who selected it (their target date becomes unset). Unpublish instead if students already use it."
                      onConfirm={() =>
                        deleteAttemptAction(attempt.id, attempt.course_id)
                      }
                    />
                  </div>
                </div>

                <details className="rounded-xl border border-border bg-bg p-3">
                  <summary className="cursor-pointer text-xs font-semibold text-ink-muted">
                    Edit attempt
                  </summary>
                  <div className="pt-3">
                    <AdminActionForm
                      key={attempt.updated_at}
                      action={updateAttemptAction}
                      submitLabel="Save attempt"
                    >
                      <input type="hidden" name="id" value={attempt.id} />
                      <input
                        type="hidden"
                        name="course_id"
                        value={attempt.course_id}
                      />
                      <div className="grid gap-3 sm:grid-cols-2">
                        <input
                          name="label"
                          defaultValue={attempt.label}
                          required
                          className="h-10 rounded-xl border border-border-strong bg-surface px-3 text-sm text-ink"
                        />
                        <input
                          name="exam_start_date"
                          type="date"
                          defaultValue={attempt.exam_start_date}
                          required
                          className="h-10 rounded-xl border border-border-strong bg-surface px-3 text-sm text-ink"
                        />
                      </div>
                    </AdminActionForm>
                  </div>
                </details>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
