import { AdminActionForm } from "@/components/AdminActionForm";
import { Breadcrumbs } from "@/components/admin/AdminPrimitives";
import { CoursesAdminClient } from "@/components/admin/CoursesAdminClient";
import { createCourseAction } from "@/lib/supabase/adminActions";
import { createClient } from "@/lib/supabase/server";

export default async function AdminCoursesPage() {
  const supabase = await createClient();
  const [{ data: courses }, { data: papers }] = await Promise.all([
    supabase
      .from("courses")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase.from("papers").select("course_id"),
  ]);

  const paperCounts: Record<string, number> = {};
  for (const p of papers ?? []) {
    paperCounts[p.course_id] = (paperCounts[p.course_id] ?? 0) + 1;
  }

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <Breadcrumbs items={[{ label: "Overview", href: "/admin" }, { label: "Courses" }]} />
        <h1 className="text-3xl font-bold text-ink">Courses</h1>
        <p className="text-sm text-ink-muted">
          Add, reorder, and publish exam levels—unpublish instead of deleting
          once students begin using a course.
        </p>
      </div>

      <details className="rounded-3xl border border-border bg-surface p-6">
        <summary className="cursor-pointer text-base font-bold text-ink">
          + Add course
        </summary>
        <div className="pt-4">
          <AdminActionForm
            action={createCourseAction}
            submitLabel="Add course"
            resetOnSuccess
          >
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <input
                name="name"
                required
                placeholder="Full name (e.g. CS Executive)"
                className="h-10 rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink"
              />
              <input
                name="short_name"
                required
                placeholder="Short name"
                className="h-10 rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink"
              />
              <input
                name="stage_label"
                required
                placeholder="Stage label"
                className="h-10 rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink"
              />
              <input
                name="slug"
                placeholder="Slug (auto if blank)"
                className="h-10 rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink"
              />
            </div>
            <textarea
              name="summary"
              rows={2}
              placeholder="Short summary shown on public pages"
              className="w-full rounded-xl border border-border-strong bg-bg px-3 py-2 text-sm text-ink"
            />
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 text-sm text-ink">
                <input type="checkbox" name="published" className="h-4 w-4 accent-primary" />
                Publish immediately
              </label>
              <label className="inline-flex items-center gap-2 text-sm text-ink">
                <span className="text-xs font-semibold text-ink-muted">Structure:</span>
                <select
                  name="has_groups"
                  defaultValue="on"
                  className="h-9 rounded-xl border border-border-strong bg-bg px-3 text-xs font-semibold text-ink"
                >
                  <option value="on">Groups (Group 1 / Group 2)</option>
                  <option value="off">Subjects only (no groups)</option>
                </select>
              </label>
            </div>
          </AdminActionForm>
        </div>
      </details>

      <CoursesAdminClient courses={courses ?? []} paperCounts={paperCounts} />
    </div>
  );
}
