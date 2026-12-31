import { notFound } from "next/navigation";
import { AdminActionForm } from "@/components/AdminActionForm";
import { Breadcrumbs, PublishSwitch } from "@/components/admin/AdminPrimitives";
import { CourseDetailClient } from "@/components/admin/CourseDetailClient";
import { CourseGroupsSwitch } from "@/components/admin/CourseGroupsSwitch";
import { PaperForm } from "@/components/admin/PaperForm";
import {
  createElectiveSlotAction,
  createPaperAction,
  toggleCoursePublishedAction,
} from "@/lib/supabase/adminActions";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/validation";

export default async function AdminCourseDetailPage({
  params,
}: {
  params: Promise<{ courseId: string }>;
}) {
  const { courseId } = await params;
  if (!isUuid(courseId)) notFound();

  const supabase = await createClient();
  const [{ data: course }, { data: slots }, { data: papers }, { data: chapters }] =
    await Promise.all([
      supabase.from("courses").select("*").eq("id", courseId).maybeSingle(),
      supabase
        .from("elective_slots")
        .select("*")
        .eq("course_id", courseId)
        .order("group_number", { ascending: true })
        .order("paper_number", { ascending: true }),
      supabase
        .from("papers")
        .select("*")
        .eq("course_id", courseId)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
      supabase.from("chapters").select("paper_id"),
    ]);

  if (!course) notFound();

  const hasGroups = course.has_groups !== false;

  const chapterCounts: Record<string, number> = {};
  for (const ch of chapters ?? []) {
    chapterCounts[ch.paper_id] = (chapterCounts[ch.paper_id] ?? 0) + 1;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <Breadcrumbs
            items={[
              { label: "Overview", href: "/admin" },
              { label: "Courses", href: "/admin/courses" },
              { label: course.short_name },
            ]}
          />
          <h1 className="text-3xl font-bold text-ink">{course.name}</h1>
          <p className="text-sm text-ink-muted">
            Add compulsory papers and elective options (codes like 1, 2, 4.1,
            7.2 generate automatically).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <CourseGroupsSwitch
            courseId={course.id}
            courseName={course.name}
            hasGroups={hasGroups}
          />
          <PublishSwitch
            published={course.published}
            label={`Publish status for ${course.name}`}
            onToggle={async (next) => {
              "use server";
              return toggleCoursePublishedAction(course.id, next);
            }}
          />
        </div>
      </div>

      {/* Add Paper */}
      <details className="rounded-3xl border border-border bg-surface p-5 sm:p-6">
        <summary className="cursor-pointer text-base font-bold text-ink">
          + Add paper or elective option
        </summary>
        <div className="pt-4">
          <PaperForm
            courseId={course.id}
            hasGroups={hasGroups}
            slots={slots ?? []}
            action={createPaperAction}
            submitLabel="Add paper"
            resetOnSuccess
          />
        </div>
      </details>

      {/* Add Elective Slot */}
      <details className="rounded-3xl border border-border bg-surface p-5 sm:p-6">
        <summary className="cursor-pointer text-sm font-bold text-ink">
          + Add elective slot
        </summary>
        <div className="pt-4">
          <AdminActionForm
            action={createElectiveSlotAction}
            submitLabel="Add slot"
            resetOnSuccess
          >
            <input type="hidden" name="course_id" value={course.id} />
            <div className={`grid gap-3 ${hasGroups ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
              {hasGroups ? (
                <select
                  name="group_number"
                  className="h-10 rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink"
                >
                  <option value={1}>Group 1</option>
                  <option value={2}>Group 2</option>
                </select>
              ) : (
                <input type="hidden" name="group_number" value="1" />
              )}
              <input
                name="paper_number"
                type="number"
                min={1}
                max={20}
                defaultValue={4}
                required
                placeholder="Paper number (e.g. 4 or 7)"
                className="h-10 rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink"
              />
              <input
                name="label"
                required
                placeholder="Slot label (e.g. Elective 1)"
                className="h-10 rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink"
              />
            </div>
          </AdminActionForm>
        </div>
      </details>

      <CourseDetailClient
        courseId={course.id}
        courseName={course.name}
        hasGroups={hasGroups}
        slots={slots ?? []}
        papers={papers ?? []}
        chapterCounts={chapterCounts}
      />
    </div>
  );
}
