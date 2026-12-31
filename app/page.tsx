import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  FileCode2,
  FileText,
  HelpCircle,
  Video,
} from "lucide-react";
import { Badge, Container } from "@/components/ui/Primitives";
import { HomeSearch, type SearchableStudyItem } from "@/components/HomeSearch";
import { TargetCalculator } from "@/components/TargetCalculator";
import { CourseIcon } from "@/components/CourseIcon";
import { formatISTDate } from "@/lib/date";
import { hasSupabaseEnv } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type RecentItem = {
  id: string;
  kind: "Study note" | "Question" | "Format" | "Lecture";
  title: string;
  subtitle: string;
  href: string;
  updatedAt: string;
};

export default async function HomePage() {
  let courses: Array<{
    id: string;
    slug: string;
    short_name: string;
    stage_label: string;
    summary: string;
    sort_order: number;
  }> = [];
  let papers: Array<{
    id: string;
    course_id: string;
    slug: string;
    code: string;
    title: string;
    group_number: number;
    paper_type: string;
    sort_order: number;
  }> = [];
  let chapters: Array<{
    id: string;
    paper_id: string;
    slug: string;
    title: string;
    sort_order: number;
  }> = [];
  let studyNotes: Array<{
    chapter_id: string;
    title: string;
    updated_at: string;
  }> = [];
  let questions: Array<{
    id: string;
    chapter_id: string;
    source: string;
    attempt: string;
    updated_at: string;
  }> = [];
  let formats: Array<{
    id: string;
    chapter_id: string;
    title: string;
    updated_at: string;
  }> = [];
  let lectures: Array<{
    id: string;
    chapter_id: string;
    title: string;
    updated_at: string;
  }> = [];

  if (hasSupabaseEnv()) {
    try {
      const supabase = await createClient();
      const [cRes, pRes, chRes, snRes, qRes, fRes, lRes] = await Promise.all([
        supabase
          .from("courses")
          .select("id, slug, short_name, stage_label, summary, sort_order")
          .eq("published", true)
          .order("sort_order", { ascending: true }),
        supabase
          .from("papers")
          .select("id, course_id, slug, code, title, group_number, paper_type, sort_order")
          .eq("published", true)
          .order("sort_order", { ascending: true }),
        supabase
          .from("chapters")
          .select("id, paper_id, slug, title, sort_order")
          .eq("published", true)
          .order("sort_order", { ascending: true }),
        supabase
          .from("study_notes")
          .select("chapter_id, title, updated_at")
          .eq("published", true),
        supabase
          .from("chapter_questions")
          .select("id, chapter_id, source, attempt, updated_at")
          .eq("published", true),
        supabase
          .from("chapter_formats")
          .select("id, chapter_id, title, updated_at")
          .eq("published", true),
        supabase
          .from("lectures")
          .select("id, chapter_id, title, updated_at")
          .eq("published", true),
      ]);

      courses = cRes.error ? [] : (cRes.data ?? []);
      papers = pRes.error ? [] : (pRes.data ?? []);
      chapters = chRes.error ? [] : (chRes.data ?? []);
      studyNotes = snRes.error ? [] : (snRes.data ?? []);
      questions = qRes.error ? [] : (qRes.data ?? []);
      formats = fRes.error ? [] : (fRes.data ?? []);
      lectures = lRes.error ? [] : (lRes.data ?? []);
    } catch {
      // Keep empty arrays — never show fake numbers.
    }
  }

  const courseById = new Map(courses.map((c) => [c.id, c]));
  const paperById = new Map(papers.map((p) => [p.id, p]));
  const chapterById = new Map(chapters.map((ch) => [ch.id, ch]));

  // Only keep published chapters that belong to published papers & courses.
  const validChapters = chapters.filter((ch) => {
    const p = paperById.get(ch.paper_id);
    return p && courseById.has(p.course_id);
  });

  // Per-paper real counts.
  const chaptersByPaper = new Map<string, number>();
  for (const ch of validChapters) {
    chaptersByPaper.set(ch.paper_id, (chaptersByPaper.get(ch.paper_id) ?? 0) + 1);
  }

  const notesByPaper = new Map<string, number>();
  for (const sn of studyNotes) {
    const ch = chapterById.get(sn.chapter_id);
    if (!ch) continue;
    notesByPaper.set(ch.paper_id, (notesByPaper.get(ch.paper_id) ?? 0) + 1);
  }

  const questionsByPaper = new Map<string, number>();
  for (const q of questions) {
    const ch = chapterById.get(q.chapter_id);
    if (!ch) continue;
    questionsByPaper.set(ch.paper_id, (questionsByPaper.get(ch.paper_id) ?? 0) + 1);
  }

  const lecturesByPaper = new Map<string, number>();
  for (const l of lectures) {
    const ch = chapterById.get(l.chapter_id);
    if (!ch) continue;
    lecturesByPaper.set(ch.paper_id, (lecturesByPaper.get(ch.paper_id) ?? 0) + 1);
  }

  // Per-course summary counts.
  const courseCounts = new Map<
    string,
    { papers: number; chapters: number; notes: number; questions: number; lectures: number }
  >();
  for (const p of papers) {
    if (!courseById.has(p.course_id)) continue;
    const prev = courseCounts.get(p.course_id) ?? {
      papers: 0,
      chapters: 0,
      notes: 0,
      questions: 0,
      lectures: 0,
    };
    courseCounts.set(p.course_id, {
      papers: prev.papers + 1,
      chapters: prev.chapters + (chaptersByPaper.get(p.id) ?? 0),
      notes: prev.notes + (notesByPaper.get(p.id) ?? 0),
      questions: prev.questions + (questionsByPaper.get(p.id) ?? 0),
      lectures: prev.lectures + (lecturesByPaper.get(p.id) ?? 0),
    });
  }

  // Build search index over real published papers & chapters.
  const searchItems: SearchableStudyItem[] = [];
  for (const p of papers) {
    const c = courseById.get(p.course_id);
    if (!c) continue;
    searchItems.push({
      type: "paper",
      title: `Paper ${p.code}: ${p.title}`,
      subtitle: `${chaptersByPaper.get(p.id) ?? 0} chapters`,
      course: c.short_name,
      href: `/courses/${c.slug}/${p.slug}`,
      keywords: `${p.code} ${p.paper_type} group ${p.group_number}`,
    });
  }
  for (const ch of validChapters) {
    const p = paperById.get(ch.paper_id)!;
    const c = courseById.get(p.course_id)!;
    searchItems.push({
      type: "chapter",
      title: ch.title,
      subtitle: `Paper ${p.code}: ${p.title}`,
      course: c.short_name,
      href: `/courses/${c.slug}/${p.slug}/${ch.slug}`,
      keywords: `${p.code} ${p.title}`,
    });
  }

  // Recently added content (only published items; section hidden if empty).
  const recentItems: RecentItem[] = [];
  for (const sn of studyNotes) {
    const ch = chapterById.get(sn.chapter_id);
    const p = ch ? paperById.get(ch.paper_id) : undefined;
    const c = p ? courseById.get(p.course_id) : undefined;
    if (!ch || !p || !c) continue;
    recentItems.push({
      id: `note-${sn.chapter_id}`,
      kind: "Study note",
      title: sn.title,
      subtitle: `${c.short_name} · Paper ${p.code} · ${ch.title}`,
      href: `/courses/${c.slug}/${p.slug}/${ch.slug}/notes`,
      updatedAt: sn.updated_at,
    });
  }
  for (const q of questions) {
    const ch = chapterById.get(q.chapter_id);
    const p = ch ? paperById.get(ch.paper_id) : undefined;
    const c = p ? courseById.get(p.course_id) : undefined;
    if (!ch || !p || !c) continue;
    recentItems.push({
      id: `q-${q.id}`,
      kind: "Question",
      title: ch.title,
      subtitle: `${c.short_name} · Paper ${p.code}${q.attempt ? ` · ${q.attempt}` : ""}${q.source ? ` · ${q.source}` : ""}`,
      href: `/courses/${c.slug}/${p.slug}/${ch.slug}/questions`,
      updatedAt: q.updated_at,
    });
  }
  for (const f of formats) {
    const ch = chapterById.get(f.chapter_id);
    const p = ch ? paperById.get(ch.paper_id) : undefined;
    const c = p ? courseById.get(p.course_id) : undefined;
    if (!ch || !p || !c) continue;
    recentItems.push({
      id: `fmt-${f.id}`,
      kind: "Format",
      title: f.title,
      subtitle: `${c.short_name} · Paper ${p.code} · ${ch.title}`,
      href: `/courses/${c.slug}/${p.slug}/${ch.slug}/formats`,
      updatedAt: f.updated_at,
    });
  }
  for (const l of lectures) {
    const ch = chapterById.get(l.chapter_id);
    const p = ch ? paperById.get(ch.paper_id) : undefined;
    const c = p ? courseById.get(p.course_id) : undefined;
    if (!ch || !p || !c) continue;
    recentItems.push({
      id: `lec-${l.id}`,
      kind: "Lecture",
      title: l.title,
      subtitle: `${c.short_name} · Paper ${p.code} · ${ch.title}`,
      href: `/courses/${c.slug}/${p.slug}/${ch.slug}`,
      updatedAt: l.updated_at,
    });
  }

  recentItems.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  const topRecent = recentItems.slice(0, 6);

  // Group published papers by course for the subjects directory.
  const coursesWithPapers = courses
    .map((c) => ({
      course: c,
      counts: courseCounts.get(c.id) ?? {
        papers: 0,
        chapters: 0,
        notes: 0,
        questions: 0,
        lectures: 0,
      },
      papers: papers.filter((p) => p.course_id === c.id),
    }))
    .filter((entry) => entry.papers.length > 0);

  return (
    <>
      {/* 1. Hero — CS Study Hub + live search */}
      <section className="relative border-b border-border overflow-x-clip">
        <div
          aria-hidden="true"
          className="pointer-events-none hero-paper-texture absolute inset-0 opacity-45"
        />
        <Container className="relative py-14 sm:py-20 lg:py-24">
          <div className="mx-auto max-w-3xl space-y-6 text-center">
            <Badge tone="accent">For Indian CS students</Badge>
            <h1 className="text-4xl font-bold tracking-tight text-ink sm:text-5xl lg:text-[3.35rem] lg:leading-[1.08]">
              CS notes, lectures, questions and study planner
            </h1>
            <p className="mx-auto max-w-2xl text-base leading-relaxed text-ink-muted sm:text-lg">
              Organized by paper and chapter for CSEET, Executive, and
              Professional students. Search any published topic below or browse
              by exam level.
            </p>

            {searchItems.length > 0 && (
              <div className="pt-2">
                <HomeSearch items={searchItems} />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <Link
                href="/courses"
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-primary-hover"
              >
                Browse courses
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/#planner"
                className="inline-flex h-11 items-center gap-2 rounded-xl border border-border-strong bg-surface px-5 text-sm font-semibold text-ink transition-colors hover:bg-surface-muted"
              >
                Study target calculator
              </Link>
            </div>
          </div>
        </Container>
      </section>

      {/* 2. Choose level: CSEET / Executive / Professional */}
      {courses.length > 0 && (
        <section
          aria-labelledby="levels-heading"
          className="py-14 md:py-18"
        >
          <Container className="space-y-8">
            <div className="max-w-2xl space-y-2">
              <h2
                id="levels-heading"
                className="text-2xl font-bold tracking-tight text-ink sm:text-3xl"
              >
                Choose your exam level
              </h2>
              <p className="text-sm text-ink-muted sm:text-base">
                Jump straight into published papers and chapters for your stage.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {courses.map((course) => {
                const counts = courseCounts.get(course.id) ?? {
                  papers: 0,
                  chapters: 0,
                  notes: 0,
                  questions: 0,
                  lectures: 0,
                };
                return (
                  <Link
                    key={course.id}
                    href={`/courses/${course.slug}`}
                    className="group flex flex-col justify-between gap-5 rounded-3xl border border-border bg-surface p-6 transition-colors hover:border-primary/40 hover:bg-surface-muted/50"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-primary-soft text-primary-text transition-colors group-hover:bg-primary group-hover:text-white">
                          <CourseIcon slug={course.slug} className="h-5 w-5" />
                        </span>
                        <Badge tone="neutral">{course.stage_label}</Badge>
                      </div>
                      <div className="space-y-1">
                        <h3 className="text-2xl font-bold text-ink">
                          {course.short_name}
                        </h3>
                        <p className="text-sm leading-relaxed text-ink-muted line-clamp-2">
                          {course.summary}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-3 border-t border-border pt-4">
                      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs font-medium text-ink-muted tabular-nums">
                        {counts.papers > 0 && (
                          <span>
                            <strong className="text-ink">{counts.papers}</strong>{" "}
                            {counts.papers === 1 ? "paper" : "papers"}
                          </span>
                        )}
                        {counts.chapters > 0 && (
                          <span>
                            <strong className="text-ink">{counts.chapters}</strong>{" "}
                            {counts.chapters === 1 ? "chapter" : "chapters"}
                          </span>
                        )}
                        {counts.notes > 0 && (
                          <span>
                            <strong className="text-ink">{counts.notes}</strong>{" "}
                            {counts.notes === 1 ? "note" : "notes"}
                          </span>
                        )}
                        {counts.questions > 0 && (
                          <span>
                            <strong className="text-ink">{counts.questions}</strong>{" "}
                            {counts.questions === 1 ? "question" : "questions"}
                          </span>
                        )}
                        {counts.lectures > 0 && (
                          <span>
                            <strong className="text-ink">{counts.lectures}</strong>{" "}
                            {counts.lectures === 1 ? "lecture" : "lectures"}
                          </span>
                        )}
                      </div>
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary-text">
                        Explore {course.short_name}
                        <ArrowRight
                          className="h-4 w-4 transition-transform group-hover:translate-x-1"
                          aria-hidden="true"
                        />
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </Container>
        </section>
      )}

      {/* 3. Subjects with real counts of chapters, notes, questions & lectures */}
      {coursesWithPapers.length > 0 && (
        <section
          aria-labelledby="subjects-heading"
          className="border-t border-border bg-surface-muted/55 py-14 md:py-18"
        >
          <Container className="space-y-10">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-2xl space-y-2">
                <h2
                  id="subjects-heading"
                  className="text-2xl font-bold tracking-tight text-ink sm:text-3xl"
                >
                  Published subjects
                </h2>
                <p className="text-sm text-ink-muted sm:text-base">
                  Real counts of published chapters, notes, questions, and
                  lectures per paper.
                </p>
              </div>
              <Link
                href="/courses"
                className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-primary-text hover:underline"
              >
                All courses
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="space-y-8">
              {coursesWithPapers.map(({ course, papers: cPapers }) => (
                <div key={course.id} className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-lg font-bold text-ink">
                      {course.short_name}
                    </h3>
                    <Link
                      href={`/courses/${course.slug}`}
                      className="text-xs font-semibold text-primary-text hover:underline"
                    >
                      View syllabus
                    </Link>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {cPapers.map((p) => {
                      const chCount = chaptersByPaper.get(p.id) ?? 0;
                      const nCount = notesByPaper.get(p.id) ?? 0;
                      const qCount = questionsByPaper.get(p.id) ?? 0;
                      const lCount = lecturesByPaper.get(p.id) ?? 0;

                      return (
                        <Link
                          key={p.id}
                          href={`/courses/${course.slug}/${p.slug}`}
                          className="group flex flex-col justify-between gap-3 rounded-2xl border border-border bg-surface p-4 transition-colors hover:border-primary/40 hover:bg-surface-muted/40"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-bold text-primary-text tabular-nums">
                                {p.code}
                              </span>
                              {p.paper_type === "elective" && (
                                <Badge tone="primary">Elective</Badge>
                              )}
                            </div>
                            <p className="text-sm font-bold text-ink leading-snug group-hover:text-primary-text">
                              {p.title}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border pt-2.5 text-[11px] font-medium text-ink-muted tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                              {chCount} {chCount === 1 ? "chapter" : "chapters"}
                            </span>
                            {nCount > 0 && (
                              <span className="inline-flex items-center gap-1 text-primary-text">
                                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                                {nCount} {nCount === 1 ? "note" : "notes"}
                              </span>
                            )}
                            {qCount > 0 && (
                              <span className="inline-flex items-center gap-1 text-accent-text">
                                <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                {qCount} {qCount === 1 ? "Q" : "Qs"}
                              </span>
                            )}
                            {lCount > 0 && (
                              <span className="inline-flex items-center gap-1 text-success-text">
                                <Video className="h-3.5 w-3.5" aria-hidden="true" />
                                {lCount} {lCount === 1 ? "lec" : "lecs"}
                              </span>
                            )}
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </Container>
        </section>
      )}

      {/* 4. Recently added content (hidden when empty) */}
      {topRecent.length > 0 && (
        <section
          aria-labelledby="recent-heading"
          className="border-t border-border py-14 md:py-18"
        >
          <Container className="space-y-6">
            <div className="max-w-2xl space-y-2">
              <h2
                id="recent-heading"
                className="text-2xl font-bold tracking-tight text-ink sm:text-3xl"
              >
                Recently added
              </h2>
              <p className="text-sm text-ink-muted sm:text-base">
                Latest published study notes, practice questions, formats, and
                lectures.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {topRecent.map((item) => {
                const Icon =
                  item.kind === "Study note"
                    ? FileText
                    : item.kind === "Question"
                      ? HelpCircle
                      : item.kind === "Format"
                        ? FileCode2
                        : Video;
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    className="group flex flex-col justify-between gap-3 rounded-2xl border border-border bg-surface p-5 transition-colors hover:border-primary/40 hover:bg-surface-muted/50"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-2.5 py-0.5 text-[11px] font-semibold text-primary-text">
                          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                          {item.kind}
                        </span>
                        <span className="text-[11px] text-ink-muted tabular-nums">
                          {formatISTDate(item.updatedAt)}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-ink leading-snug group-hover:text-primary-text line-clamp-2">
                        {item.title}
                      </h3>
                      <p className="text-xs text-ink-muted truncate">
                        {item.subtitle}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </Container>
        </section>
      )}

      {/* 5. Compact study planner & calculator section */}
      <section
        id="planner"
        aria-labelledby="planner-heading"
        className="scroll-mt-20 border-t border-border bg-surface-muted/55 py-14 md:py-18"
      >
        <Container className="space-y-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl space-y-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary-text">
                <CalendarClock className="h-4 w-4" aria-hidden="true" />
                Study planner
              </span>
              <h2
                id="planner-heading"
                className="text-2xl font-bold tracking-tight text-ink sm:text-3xl"
              >
                How many hours a day do you need?
              </h2>
              <p className="text-sm text-ink-muted sm:text-base">
                Estimate your daily target with a protected revision buffer, or
                sign in to save your subjects and track days left to your exam.
              </p>
            </div>
            <Link
              href="/login"
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-border-strong bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-muted"
            >
              Save my plan
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <TargetCalculator />
        </Container>
      </section>
    </>
  );
}
