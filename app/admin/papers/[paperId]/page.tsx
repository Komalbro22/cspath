import { notFound } from "next/navigation";
import { AdminActionForm } from "@/components/AdminActionForm";
import { Breadcrumbs, PublishSwitch } from "@/components/admin/AdminPrimitives";
import { BulkChapterHelper } from "@/components/admin/BulkChapterHelper";
import { ChaptersTableClient } from "@/components/admin/ChaptersTableClient";
import {
  bulkCreateChaptersAction,
  createChapterAction,
  togglePaperPublishedAction,
} from "@/lib/supabase/adminActions";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/validation";

export default async function AdminPaperChaptersPage({
  params,
}: {
  params: Promise<{ paperId: string }>;
}) {
  const { paperId } = await params;
  if (!isUuid(paperId)) notFound();

  const supabase = await createClient();
  const { data: paper } = await supabase
    .from("papers")
    .select("*")
    .eq("id", paperId)
    .maybeSingle();

  if (!paper) notFound();

  const [{ data: course }, { data: chapters }] = await Promise.all([
    supabase
      .from("courses")
      .select("id, short_name")
      .eq("id", paper.course_id)
      .maybeSingle(),
    supabase
      .from("chapters")
      .select("*")
      .eq("paper_id", paperId)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
  ]);

  const chapterList = chapters ?? [];
  const chapterIds = chapterList.map((c) => c.id);

  const lectureCounts: Record<string, number> = {};
  const noteCounts: Record<string, number> = {};

  if (chapterIds.length > 0) {
    const [{ data: lectures }, { data: notes }] = await Promise.all([
      supabase.from("lectures").select("chapter_id").in("chapter_id", chapterIds),
      supabase.from("notes").select("chapter_id").in("chapter_id", chapterIds),
    ]);
    for (const l of lectures ?? []) {
      lectureCounts[l.chapter_id] = (lectureCounts[l.chapter_id] ?? 0) + 1;
    }
    for (const n of notes ?? []) {
      noteCounts[n.chapter_id] = (noteCounts[n.chapter_id] ?? 0) + 1;
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <Breadcrumbs
            items={[
              { label: "Overview", href: "/admin" },
              { label: "Courses", href: "/admin/courses" },
              {
                label: course?.short_name ?? "Course",
                href: `/admin/courses/${paper.course_id}`,
              },
              { label: `Paper ${paper.code}` },
            ]}
          />
          <h1 className="text-3xl font-bold text-ink">{paper.title}</h1>
          <p className="text-sm text-ink-muted">
            Group {paper.group_number} · Code {paper.code} — add chapters
            individually or paste one title per line to build the table quickly.
          </p>
        </div>
        <PublishSwitch
          published={paper.published}
          label={`Publish status for Paper ${paper.code}`}
          onToggle={async (val) => {
            "use server";
            return togglePaperPublishedAction(paper.id, paper.course_id, val);
          }}
        />
      </div>

      {/* Add single & bulk chapters */}
      <div className="grid gap-5 lg:grid-cols-2">
        <details className="rounded-3xl border border-border bg-surface p-5 sm:p-6">
          <summary className="cursor-pointer text-base font-bold text-ink">
            + Add single chapter
          </summary>
          <div className="pt-4">
            <AdminActionForm
              action={createChapterAction}
              submitLabel="Add chapter"
              resetOnSuccess
            >
              <input type="hidden" name="paper_id" value={paper.id} />
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  name="title"
                  required
                  placeholder="Chapter title"
                  className="h-10 rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink sm:col-span-2"
                />
                <input
                  name="effort_hours"
                  type="number"
                  step="0.5"
                  min="0.5"
                  max="200"
                  defaultValue="4"
                  required
                  placeholder="Effort hours"
                  className="h-10 rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink"
                />
                <input
                  name="weightage"
                  type="number"
                  step="1"
                  min="0"
                  max="100"
                  defaultValue="5"
                  required
                  placeholder="Weightage %"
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
          </div>
        </details>

        <details className="rounded-3xl border border-border bg-surface p-5 sm:p-6">
          <summary className="cursor-pointer text-base font-bold text-ink">
            + Bulk add chapters (paste lines)
          </summary>
          <div className="pt-4">
            <AdminActionForm
              action={bulkCreateChaptersAction}
              submitLabel="Add all chapters"
              resetOnSuccess
            >
              <input type="hidden" name="paper_id" value={paper.id} />
              <BulkChapterHelper placeholder={"Governance Framework\nBoard Effectiveness\nStakeholder Engagement"} />
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-muted">
                    Default effort hours
                  </label>
                  <input
                    name="effort_hours"
                    type="number"
                    step="0.5"
                    min="0.5"
                    max="200"
                    defaultValue="4"
                    required
                    className="h-10 w-full rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-ink-muted">
                    Default weightage %
                  </label>
                  <input
                    name="weightage"
                    type="number"
                    step="1"
                    min="0"
                    max="100"
                    defaultValue="5"
                    required
                    className="h-10 w-full rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink"
                  />
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-sm text-ink">
                <input
                  type="checkbox"
                  name="published"
                  className="h-4 w-4 accent-primary"
                />
                Publish all immediately
              </label>
            </AdminActionForm>
          </div>
        </details>
      </div>

      <ChaptersTableClient
        paperId={paper.id}
        chapters={chapterList}
        lectureCounts={lectureCounts}
        noteCounts={noteCounts}
      />
    </div>
  );
}
