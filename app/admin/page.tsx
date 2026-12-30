import Link from "next/link";
import { AlertCircle, ArrowRight, CheckCircle2 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";

export default async function AdminOverviewPage() {
  const supabase = await createClient();
  const today = new Date().toISOString().slice(0, 10);

  const [
    { data: courses },
    { data: papers },
    { data: chapters },
    { data: attempts },
    { data: slots },
    { count: lecturesCount },
    { count: notesCount },
  ] = await Promise.all([
    supabase.from("courses").select("id, name, short_name, slug, published"),
    supabase
      .from("papers")
      .select("id, course_id, title, code, paper_type, slot_id, published"),
    supabase.from("chapters").select("id, paper_id, title, published"),
    supabase
      .from("attempts")
      .select("id, course_id, label, exam_start_date, published"),
    supabase
      .from("elective_slots")
      .select("id, course_id, group_number, paper_number, label"),
    supabase.from("lectures").select("*", { count: "exact", head: true }),
    supabase.from("notes").select("*", { count: "exact", head: true }),
  ]);

  const courseList = courses ?? [];
  const paperList = papers ?? [];
  const chapterList = chapters ?? [];
  const attemptList = attempts ?? [];
  const slotList = slots ?? [];

  const chapterCountByPaper = new Map<string, number>();
  for (const ch of chapterList) {
    chapterCountByPaper.set(ch.paper_id, (chapterCountByPaper.get(ch.paper_id) ?? 0) + 1);
  }

  const publishedOptionsBySlot = new Map<string, number>();
  for (const p of paperList) {
    if (p.paper_type === "elective" && p.slot_id && p.published) {
      publishedOptionsBySlot.set(p.slot_id, (publishedOptionsBySlot.get(p.slot_id) ?? 0) + 1);
    }
  }

  const courseNameById = new Map(courseList.map((c) => [c.id, c.short_name]));

  // Build "Needs attention" items
  const attention: { kind: string; title: string; detail: string; href: string }[] = [];

  for (const course of courseList) {
    if (!course.published) {
      attention.push({
        kind: "Unpublished course",
        title: course.name,
        detail: "Hidden from students and onboarding.",
        href: `/admin/courses/${course.id}`,
      });
    } else {
      const hasFuture = attemptList.some(
        (a) => a.course_id === course.id && a.published && a.exam_start_date >= today
      );
      if (!hasFuture) {
        attention.push({
          kind: "No future attempt",
          title: course.name,
          detail: "Add and publish an upcoming exam date so students can see days left.",
          href: `/admin/attempts`,
        });
      }
    }
  }

  for (const slot of slotList) {
    const optCount = publishedOptionsBySlot.get(slot.id) ?? 0;
    if (optCount === 0) {
      attention.push({
        kind: "Empty elective slot",
        title: `${courseNameById.get(slot.course_id) ?? "Course"} · Group ${slot.group_number} · Paper ${slot.paper_number} (${slot.label})`,
        detail: "No published elective options added yet.",
        href: `/admin/courses/${slot.course_id}`,
      });
    }
  }

  for (const paper of paperList) {
    const chCount = chapterCountByPaper.get(paper.id) ?? 0;
    if (chCount === 0) {
      attention.push({
        kind: "No chapters",
        title: `${courseNameById.get(paper.course_id) ?? "Course"} · Paper ${paper.code}: ${paper.title}`,
        detail: "Add chapters with effort hours to power student daily targets.",
        href: `/admin/papers/${paper.id}`,
      });
    }
    if (!paper.published) {
      attention.push({
        kind: "Unpublished paper",
        title: `${courseNameById.get(paper.course_id) ?? "Course"} · Paper ${paper.code}: ${paper.title}`,
        detail: "Verify from ICSI before switching to Published.",
        href: `/admin/courses/${paper.course_id}`,
      });
    }
  }

  const draftChapters = chapterList.filter((c) => !c.published).length;
  const draftAttempts = attemptList.filter((a) => !a.published).length;

  const stats = [
    { label: "Courses", value: courseList.length },
    {
      label: "Papers",
      value: paperList.length,
      sub: `${paperList.filter((p) => !p.published).length} draft`,
    },
    {
      label: "Chapters",
      value: chapterList.length,
      sub: `${draftChapters} draft`,
    },
    { label: "Elective slots", value: slotList.length },
    {
      label: "Attempts",
      value: attemptList.length,
      sub: `${draftAttempts} draft`,
    },
    { label: "Lectures / Notes", value: `${lecturesCount ?? 0} / ${notesCount ?? 0}` },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-3xl font-bold text-ink">Overview</h1>
          <p className="text-sm text-ink-muted">
            One glance at syllabus coverage and items that still need review
            before publishing.
          </p>
        </div>
        <Link
          href="/admin/courses"
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover"
        >
          Manage courses
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {stats.map((s) => (
          <div
            key={s.label}
            className="rounded-2xl border border-border bg-surface p-5 space-y-1"
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              {s.label}
            </p>
            <p className="font-display text-3xl font-bold tabular-nums text-ink">
              {s.value}
            </p>
            {s.sub && (
              <p className="text-xs font-medium text-accent-text">{s.sub}</p>
            )}
          </div>
        ))}
      </div>

      {/* Needs attention list */}
      <section className="overflow-hidden rounded-3xl border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border bg-surface-muted/60 px-6 py-4">
          <h2 className="text-lg font-bold text-ink">Needs attention</h2>
          <span className="text-xs font-semibold text-ink-muted tabular-nums">
            {attention.length} {attention.length === 1 ? "item" : "items"}
          </span>
        </div>

        {attention.length === 0 ? (
          <div className="flex items-center gap-2.5 px-6 py-8 text-sm text-success-text font-medium">
            <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
            Everything looks published and ready for students.
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {attention.map((item, idx) => (
              <li
                key={`${item.kind}-${item.title}-${idx}`}
                className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-accent-text"
                    aria-hidden="true"
                  />
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wide text-accent-text">
                      {item.kind}
                    </p>
                    <p className="text-sm font-semibold text-ink truncate">
                      {item.title}
                    </p>
                    <p className="text-xs text-ink-muted">{item.detail}</p>
                  </div>
                </div>
                <Link
                  href={item.href}
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-border-strong bg-bg px-3 text-xs font-semibold text-ink hover:bg-surface-muted"
                >
                  Open
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
