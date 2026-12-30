import { AdminActionForm } from "@/components/AdminActionForm";
import { Breadcrumbs } from "@/components/admin/AdminPrimitives";
import { AttemptsClient } from "@/components/admin/AttemptsClient";
import { createAttemptAction } from "@/lib/supabase/adminActions";
import { createClient } from "@/lib/supabase/server";

export default async function AdminAttemptsPage() {
  const supabase = await createClient();
  const [{ data: courses }, { data: attempts }] = await Promise.all([
    supabase
      .from("courses")
      .select("*")
      .order("sort_order", { ascending: true }),
    supabase
      .from("attempts")
      .select("*")
      .order("exam_start_date", { ascending: true }),
  ]);

  const courseList = courses ?? [];

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <Breadcrumbs
          items={[
            { label: "Overview", href: "/admin" },
            { label: "Attempts" },
          ]}
        />
        <h1 className="text-3xl font-bold text-ink">Exam attempts</h1>
        <p className="text-sm text-ink-muted">
          Publish official exam start dates for each course so student
          dashboards can calculate days left accurately.
        </p>
      </div>

      <section className="rounded-3xl border border-border bg-surface p-6 space-y-4">
        <h2 className="text-lg font-bold text-ink">Add exam attempt</h2>
        {courseList.length === 0 ? (
          <p className="text-sm text-ink-muted">
            Add a course first before creating exam attempts.
          </p>
        ) : (
          <AdminActionForm
            action={createAttemptAction}
            submitLabel="Add attempt"
            resetOnSuccess
          >
            <div className="grid gap-3 sm:grid-cols-3">
              <select
                name="course_id"
                required
                className="h-10 rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink"
              >
                {courseList.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input
                name="label"
                required
                placeholder="e.g. June 2027"
                className="h-10 rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink"
              />
              <input
                name="exam_start_date"
                type="date"
                required
                className="h-10 rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                name="published"
                className="h-4 w-4 accent-primary"
              />
              Publish immediately
            </label>
          </AdminActionForm>
        )}
      </section>

      <AttemptsClient courses={courseList} attempts={attempts ?? []} />
    </div>
  );
}
