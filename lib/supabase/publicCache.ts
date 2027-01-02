import { unstable_cache } from "next/cache";
import { hasSupabaseEnv } from "./config";
import { createPublicClient } from "./publicClient";
import type {
  ChapterFormatRow,
  ChapterQuestionRow,
  ChapterRow,
  CourseRow,
  LectureRow,
  NoteRow,
  PaperRow,
  StudyNoteRow,
} from "./types";

export const PUBLIC_CACHE_TAG = "public-content";
const PUBLIC_REVALIDATE_SECONDS = 3600; // 1 hour + instant tag invalidation on admin mutations

export interface CachedChapterBundle {
  course: CourseRow;
  paper: PaperRow;
  chapter: ChapterRow;
  tabs: {
    hasNote: boolean;
    questionsCount: number;
    formatsCount: number;
    quizCount: number;
  };
  basePath: string;
}

export interface HomePageData {
  courses: Array<Pick<CourseRow, "id" | "slug" | "short_name" | "stage_label" | "summary" | "sort_order">>;
  papers: Array<Pick<PaperRow, "id" | "course_id" | "slug" | "code" | "title" | "group_number" | "paper_type" | "sort_order">>;
  chapters: Array<Pick<ChapterRow, "id" | "paper_id" | "slug" | "title" | "sort_order">>;
  studyNotes: Array<{ chapter_id: string; title: string; updated_at: string }>;
  questions: Array<{ id: string; chapter_id: string; source: string; attempt: string; updated_at: string }>;
  formats: Array<{ id: string; chapter_id: string; title: string; updated_at: string }>;
  lectures: Array<{ id: string; chapter_id: string; title: string; updated_at: string }>;
}

export const getCachedHomeData = unstable_cache(
  async (): Promise<HomePageData> => {
    if (!hasSupabaseEnv()) {
      return {
        courses: [],
        papers: [],
        chapters: [],
        studyNotes: [],
        questions: [],
        formats: [],
        lectures: [],
      };
    }

    try {
      const supabase = createPublicClient();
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

      return {
        courses: cRes.error ? [] : (cRes.data ?? []),
        papers: pRes.error ? [] : (pRes.data ?? []),
        chapters: chRes.error ? [] : (chRes.data ?? []),
        studyNotes: snRes.error ? [] : (snRes.data ?? []),
        questions: qRes.error ? [] : (qRes.data ?? []),
        formats: fRes.error ? [] : (fRes.data ?? []),
        lectures: lRes.error ? [] : (lRes.data ?? []),
      };
    } catch {
      return {
        courses: [],
        papers: [],
        chapters: [],
        studyNotes: [],
        questions: [],
        formats: [],
        lectures: [],
      };
    }
  },
  ["home-public-data"],
  { tags: [PUBLIC_CACHE_TAG], revalidate: PUBLIC_REVALIDATE_SECONDS }
);

export const getCachedPublishedCourses = unstable_cache(
  async (): Promise<{ courses: CourseRow[]; tableReady: boolean }> => {
    if (!hasSupabaseEnv()) return { courses: [], tableReady: false };
    try {
      const supabase = createPublicClient();
      const { data, error } = await supabase
        .from("courses")
        .select("*")
        .eq("published", true)
        .order("sort_order", { ascending: true });

      if (error) return { courses: [], tableReady: false };
      return { courses: data ?? [], tableReady: true };
    } catch {
      return { courses: [], tableReady: false };
    }
  },
  ["published-courses"],
  { tags: [PUBLIC_CACHE_TAG], revalidate: PUBLIC_REVALIDATE_SECONDS }
);

export const getCachedCourseWithPapers = unstable_cache(
  async (
    slug: string
  ): Promise<{
    course: CourseRow | null;
    papers: PaperRow[];
    chapterCounts: Record<string, number>;
    tableReady: boolean;
  }> => {
    if (!hasSupabaseEnv()) {
      return { course: null, papers: [], chapterCounts: {}, tableReady: false };
    }
    try {
      const supabase = createPublicClient();
      const { data: course, error: courseError } = await supabase
        .from("courses")
        .select("*")
        .eq("slug", slug)
        .eq("published", true)
        .maybeSingle();

      if (courseError) {
        return { course: null, papers: [], chapterCounts: {}, tableReady: false };
      }
      if (!course) {
        return { course: null, papers: [], chapterCounts: {}, tableReady: true };
      }

      const { data: papers } = await supabase
        .from("papers")
        .select("*")
        .eq("course_id", course.id)
        .eq("published", true)
        .order("sort_order", { ascending: true });

      const paperList = papers ?? [];
      const chapterCounts: Record<string, number> = {};

      if (paperList.length > 0) {
        const { data: chapters } = await supabase
          .from("chapters")
          .select("paper_id")
          .in(
            "paper_id",
            paperList.map((p) => p.id)
          )
          .eq("published", true);

        for (const ch of chapters ?? []) {
          chapterCounts[ch.paper_id] = (chapterCounts[ch.paper_id] ?? 0) + 1;
        }
      }

      return { course, papers: paperList, chapterCounts, tableReady: true };
    } catch {
      return { course: null, papers: [], chapterCounts: {}, tableReady: false };
    }
  },
  ["course-with-papers"],
  { tags: [PUBLIC_CACHE_TAG], revalidate: PUBLIC_REVALIDATE_SECONDS }
);

export const getCachedPaperWithChapters = unstable_cache(
  async (
    courseSlug: string,
    paperSlug: string
  ): Promise<{
    course: Pick<CourseRow, "id" | "slug" | "name" | "short_name" | "has_groups"> | null;
    paper: Pick<PaperRow, "id" | "slug" | "code" | "title" | "group_name" | "paper_type" | "is_elective"> | null;
    chapters: Array<Pick<ChapterRow, "id" | "slug" | "title" | "effort_hours" | "weightage" | "sort_order">>;
  }> => {
    if (!hasSupabaseEnv()) return { course: null, paper: null, chapters: [] };
    try {
      const supabase = createPublicClient();
      const { data: paperJoin } = await supabase
        .from("papers")
        .select(
          "id, slug, code, title, group_name, paper_type, is_elective, courses!inner(id, slug, name, short_name, has_groups, published)"
        )
        .eq("slug", paperSlug)
        .eq("published", true)
        .eq("courses.slug", courseSlug)
        .eq("courses.published", true)
        .maybeSingle();

      if (!paperJoin) return { course: null, paper: null, chapters: [] };

      const courseObj = Array.isArray(paperJoin.courses)
        ? paperJoin.courses[0]
        : paperJoin.courses;

      if (!courseObj) return { course: null, paper: null, chapters: [] };

      const { data: chapters } = await supabase
        .from("chapters")
        .select("id, slug, title, effort_hours, weightage, sort_order")
        .eq("paper_id", paperJoin.id)
        .eq("published", true)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true });

      return {
        course: {
          id: courseObj.id,
          slug: courseObj.slug,
          name: courseObj.name,
          short_name: courseObj.short_name,
          has_groups: courseObj.has_groups,
        },
        paper: {
          id: paperJoin.id,
          slug: paperJoin.slug,
          code: paperJoin.code,
          title: paperJoin.title,
          group_name: paperJoin.group_name,
          paper_type: paperJoin.paper_type,
          is_elective: paperJoin.is_elective,
        },
        chapters: chapters ?? [],
      };
    } catch {
      return { course: null, paper: null, chapters: [] };
    }
  },
  ["paper-with-chapters"],
  { tags: [PUBLIC_CACHE_TAG], revalidate: PUBLIC_REVALIDATE_SECONDS }
);

/**
 * Single joined query for public chapter metadata + redirect fallback + tab counts.
 */
export const getCachedPublicChapter = unstable_cache(
  async (
    courseSlug: string,
    paperSlug: string,
    chapterSlug: string,
    subTab: "" | "notes" | "questions" | "formats" | "quiz" = ""
  ): Promise<
    | { status: "ok"; data: CachedChapterBundle }
    | { status: "redirect"; redirectTo: string }
    | { status: "not_found" }
  > => {
    if (!hasSupabaseEnv()) return { status: "not_found" };
    try {
      const supabase = createPublicClient();
      const { data: joined } = await supabase
        .from("chapters")
        .select(
          "*, papers!inner(*, courses!inner(*))"
        )
        .eq("slug", chapterSlug)
        .eq("published", true)
        .eq("papers.slug", paperSlug)
        .eq("papers.published", true)
        .eq("papers.courses.slug", courseSlug)
        .eq("papers.courses.published", true)
        .maybeSingle();

      if (!joined) {
        // Fallback: check saved 308 slug redirect with one joined query.
        const { data: red } = await supabase
          .from("chapter_slug_redirects")
          .select(
            "chapters!inner(slug, published), papers!inner(slug, published, courses!inner(slug, published))"
          )
          .eq("old_slug", chapterSlug)
          .eq("papers.slug", paperSlug)
          .eq("papers.published", true)
          .eq("papers.courses.slug", courseSlug)
          .eq("papers.courses.published", true)
          .eq("chapters.published", true)
          .maybeSingle();

        if (red) {
          const chObj = Array.isArray(red.chapters) ? red.chapters[0] : red.chapters;
          const pObj = Array.isArray(red.papers) ? red.papers[0] : red.papers;
          const cObj = pObj
            ? Array.isArray(pObj.courses)
              ? pObj.courses[0]
              : pObj.courses
            : null;
          if (chObj?.slug && pObj?.slug && cObj?.slug) {
            const suffix = subTab ? `/${subTab}` : "";
            return {
              status: "redirect",
              redirectTo: `/courses/${cObj.slug}/${pObj.slug}/${chObj.slug}${suffix}`,
            };
          }
        }
        return { status: "not_found" };
      }

      const paperRaw = Array.isArray(joined.papers) ? joined.papers[0] : joined.papers;
      const courseRaw = paperRaw
        ? Array.isArray(paperRaw.courses)
          ? paperRaw.courses[0]
          : paperRaw.courses
        : null;

      if (!paperRaw || !courseRaw) return { status: "not_found" };

      const { papers: _p, ...chapterRow } = joined as ChapterRow & { papers: unknown };
      void _p;
      const { courses: _c, ...paperRow } = paperRaw as PaperRow & { courses: unknown };
      void _c;
      const courseRow = courseRaw as CourseRow;

      const [noteRes, qRes, fRes, quizRes] = await Promise.all([
        supabase
          .from("study_notes")
          .select("published")
          .eq("chapter_id", chapterRow.id)
          .eq("published", true)
          .maybeSingle(),
        supabase
          .from("chapter_questions")
          .select("id", { count: "exact", head: true })
          .eq("chapter_id", chapterRow.id)
          .eq("published", true),
        supabase
          .from("chapter_formats")
          .select("id", { count: "exact", head: true })
          .eq("chapter_id", chapterRow.id)
          .eq("published", true),
        supabase.rpc("get_chapter_quiz_count", {
          p_chapter_id: chapterRow.id,
        }),
      ]);

      return {
        status: "ok",
        data: {
          course: courseRow,
          paper: paperRow,
          chapter: chapterRow,
          tabs: {
            hasNote: Boolean(!noteRes.error && noteRes.data),
            questionsCount: qRes.error ? 0 : (qRes.count ?? 0),
            formatsCount: fRes.error ? 0 : (fRes.count ?? 0),
            quizCount: quizRes.error ? 0 : Number(quizRes.data ?? 0),
          },
          basePath: `/courses/${courseRow.slug}/${paperRow.slug}/${chapterRow.slug}`,
        },
      };
    } catch {
      return { status: "not_found" };
    }
  },
  ["public-chapter-bundle"],
  { tags: [PUBLIC_CACHE_TAG], revalidate: PUBLIC_REVALIDATE_SECONDS }
);

export const getCachedChapterOverviewContent = unstable_cache(
  async (chapterId: string): Promise<{
    lectures: Array<
      Pick<
        LectureRow,
        | "id"
        | "title"
        | "youtube_id"
        | "faculty"
        | "duration_minutes"
        | "start_seconds"
        | "end_seconds"
        | "freshness_status"
        | "attempt_label"
        | "coverage_note"
        | "update_notes"
        | "suggested_by_name"
      >
    >;
    notes: Array<Pick<NoteRow, "id" | "title" | "source_url" | "author">>;
    community: Array<{
      id: string;
      kind: string;
      title: string;
      source_url: string | null;
      original_filename: string | null;
      file_size_bytes: number | null;
      contributor_name: string;
      source_attribution: string;
      created_at: string;
    }>;
  }> => {
    const supabase = createPublicClient();
    const [lecRes, noteRes, commRes] = await Promise.all([
      supabase
        .from("lectures")
        .select(
          "id, title, youtube_id, faculty, duration_minutes, start_seconds, end_seconds, freshness_status, attempt_label, coverage_note, update_notes, suggested_by_name"
        )
        .eq("chapter_id", chapterId)
        .eq("published", true)
        .eq("hidden_by_report", false)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
      supabase
        .from("notes")
        .select("id, title, source_url, author")
        .eq("chapter_id", chapterId)
        .eq("published", true)
        .eq("hidden_by_report", false)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
      supabase.rpc("get_approved_chapter_submissions", {
        p_chapter_id: chapterId,
      }),
    ]);

    // Graceful fallback if freshness/update_notes/suggested_by_name/clip migrations haven't run yet.
    type CachedLec = Pick<
      LectureRow,
      | "id"
      | "title"
      | "youtube_id"
      | "faculty"
      | "duration_minutes"
      | "start_seconds"
      | "end_seconds"
      | "freshness_status"
      | "attempt_label"
      | "coverage_note"
      | "update_notes"
      | "suggested_by_name"
    >;
    let lectures: CachedLec[] = [];
    if (lecRes.error) {
      const fb0 = await supabase
        .from("lectures")
        .select(
          "id, title, youtube_id, faculty, duration_minutes, start_seconds, end_seconds, suggested_by_name"
        )
        .eq("chapter_id", chapterId)
        .eq("published", true)
        .eq("hidden_by_report", false)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true });
      if (!fb0.error) {
        lectures = (fb0.data ?? []).map((l) => ({
          ...l,
          freshness_status: "unknown",
          attempt_label: null,
          coverage_note: "",
          update_notes: [],
        }));
      } else {
        const fb = await supabase
          .from("lectures")
          .select("id, title, youtube_id, faculty, duration_minutes, start_seconds, end_seconds")
          .eq("chapter_id", chapterId)
          .eq("published", true)
          .eq("hidden_by_report", false)
          .order("sort_order", { ascending: true })
          .order("created_at", { ascending: true });
        if (fb.error) {
          const fb2 = await supabase
            .from("lectures")
            .select("id, title, youtube_id, faculty, duration_minutes")
            .eq("chapter_id", chapterId)
            .eq("published", true)
            .eq("hidden_by_report", false)
            .order("sort_order", { ascending: true })
            .order("created_at", { ascending: true });
          lectures = (fb2.data ?? []).map((l) => ({
            ...l,
            start_seconds: null,
            end_seconds: null,
            freshness_status: "unknown",
            attempt_label: null,
            coverage_note: "",
            update_notes: [],
            suggested_by_name: null,
          }));
        } else {
          lectures = (fb.data ?? []).map((l) => ({
            ...l,
            freshness_status: "unknown",
            attempt_label: null,
            coverage_note: "",
            update_notes: [],
            suggested_by_name: null,
          }));
        }
      }
    } else {
      lectures = lecRes.data ?? [];
    }

    return {
      lectures,
      notes: noteRes.error ? [] : (noteRes.data ?? []),
      community: commRes.error ? [] : (commRes.data ?? []),
    };
  },
  ["public-chapter-overview"],
  { tags: [PUBLIC_CACHE_TAG], revalidate: PUBLIC_REVALIDATE_SECONDS }
);

export const getCachedPublicStudyNote = unstable_cache(
  async (chapterId: string): Promise<StudyNoteRow | null> => {
    const supabase = createPublicClient();
    const { data, error } = await supabase
      .from("study_notes")
      .select("*")
      .eq("chapter_id", chapterId)
      .eq("published", true)
      .maybeSingle();
    return error ? null : (data ?? null);
  },
  ["public-chapter-study-note"],
  { tags: [PUBLIC_CACHE_TAG], revalidate: PUBLIC_REVALIDATE_SECONDS }
);

export const getCachedPublicQuestions = unstable_cache(
  async (chapterId: string): Promise<ChapterQuestionRow[]> => {
    const supabase = createPublicClient();
    const { data, error } = await supabase
      .from("chapter_questions")
      .select("*")
      .eq("chapter_id", chapterId)
      .eq("published", true)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });
    return error ? [] : (data ?? []);
  },
  ["public-chapter-questions"],
  { tags: [PUBLIC_CACHE_TAG], revalidate: PUBLIC_REVALIDATE_SECONDS }
);

export const getCachedPublicFormats = unstable_cache(
  async (chapterId: string): Promise<ChapterFormatRow[]> => {
    const supabase = createPublicClient();
    const { data, error } = await supabase
      .from("chapter_formats")
      .select("*")
      .eq("chapter_id", chapterId)
      .eq("published", true)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });
    return error ? [] : (data ?? []);
  },
  ["public-chapter-formats"],
  { tags: [PUBLIC_CACHE_TAG], revalidate: PUBLIC_REVALIDATE_SECONDS }
);

export const getCachedNotesIndexData = unstable_cache(
  async () => {
    const supabase = createPublicClient();
    const [coursesRes, papersRes, chaptersRes, studyNotesRes] = await Promise.all([
      supabase
        .from("courses")
        .select("id, slug, short_name, sort_order")
        .eq("published", true)
        .order("sort_order", { ascending: true }),
      supabase
        .from("papers")
        .select("id, course_id, slug, code, title, sort_order")
        .eq("published", true)
        .order("sort_order", { ascending: true }),
      supabase
        .from("chapters")
        .select("id, paper_id, slug, title, sort_order")
        .eq("published", true)
        .order("sort_order", { ascending: true }),
      supabase
        .from("study_notes")
        .select("chapter_id, title, summary, updated_at")
        .eq("published", true),
    ]);
    return {
      courses: coursesRes.error ? [] : (coursesRes.data ?? []),
      papers: papersRes.error ? [] : (papersRes.data ?? []),
      chapters: chaptersRes.error ? [] : (chaptersRes.data ?? []),
      studyNotes: studyNotesRes.error ? [] : (studyNotesRes.data ?? []),
    };
  },
  ["public-notes-index"],
  { tags: [PUBLIC_CACHE_TAG], revalidate: PUBLIC_REVALIDATE_SECONDS }
);

export const getCachedQuestionsIndexData = unstable_cache(
  async () => {
    const supabase = createPublicClient();
    const [coursesRes, papersRes, chaptersRes, questionsRes] = await Promise.all([
      supabase
        .from("courses")
        .select("id, slug, short_name, sort_order")
        .eq("published", true)
        .order("sort_order", { ascending: true }),
      supabase
        .from("papers")
        .select("id, course_id, slug, code, title, sort_order")
        .eq("published", true)
        .order("sort_order", { ascending: true }),
      supabase
        .from("chapters")
        .select("id, paper_id, slug, title, sort_order")
        .eq("published", true)
        .order("sort_order", { ascending: true }),
      supabase
        .from("chapter_questions")
        .select("chapter_id, updated_at")
        .eq("published", true),
    ]);
    return {
      courses: coursesRes.error ? [] : (coursesRes.data ?? []),
      papers: papersRes.error ? [] : (papersRes.data ?? []),
      chapters: chaptersRes.error ? [] : (chaptersRes.data ?? []),
      questions: questionsRes.error ? [] : (questionsRes.data ?? []),
    };
  },
  ["public-questions-index"],
  { tags: [PUBLIC_CACHE_TAG], revalidate: PUBLIC_REVALIDATE_SECONDS }
);

/**
 * Returns IDs of published chapters and papers that contain at least 1 published
 * rich resource (study note, question, format, or lecture).
 * Empty shells are marked `noindex, follow` and omitted from sitemap.xml until
 * content is published, then flip to indexable automatically on cache invalidation.
 */
export const getCachedContentCoverage = unstable_cache(
  async (): Promise<{
    chapterIds: string[];
    paperIds: string[];
  }> => {
    if (!hasSupabaseEnv()) return { chapterIds: [], paperIds: [] };
    try {
      const supabase = createPublicClient();
      const [snRes, qRes, fRes, lRes, chRes] = await Promise.all([
        supabase.from("study_notes").select("chapter_id").eq("published", true),
        supabase.from("chapter_questions").select("chapter_id").eq("published", true),
        supabase.from("chapter_formats").select("chapter_id").eq("published", true),
        supabase
          .from("lectures")
          .select("chapter_id")
          .eq("published", true)
          .eq("hidden_by_report", false),
        supabase.from("chapters").select("id, paper_id").eq("published", true),
      ]);

      const withContent = new Set<string>();
      for (const r of snRes.data ?? []) withContent.add(r.chapter_id);
      for (const r of qRes.data ?? []) withContent.add(r.chapter_id);
      for (const r of fRes.data ?? []) withContent.add(r.chapter_id);
      for (const r of lRes.data ?? []) withContent.add(r.chapter_id);

      const paperIds = new Set<string>();
      for (const ch of chRes.data ?? []) {
        if (withContent.has(ch.id)) paperIds.add(ch.paper_id);
      }

      return {
        chapterIds: Array.from(withContent),
        paperIds: Array.from(paperIds),
      };
    } catch {
      return { chapterIds: [], paperIds: [] };
    }
  },
  ["public-content-coverage"],
  { tags: [PUBLIC_CACHE_TAG], revalidate: PUBLIC_REVALIDATE_SECONDS }
);

export interface PaperCoverageStats {
  notes: number;
  questions: number;
  formats: number;
  lectures: number;
  chaptersWithContent: number;
}

export interface CourseCoverageStats {
  notes: number;
  questions: number;
  formats: number;
  lectures: number;
  papersWithContent: number;
}

export interface ReadyPaperSummary {
  courseId: string;
  courseSlug: string;
  courseName: string;
  paperId: string;
  paperSlug: string;
  paperCode: string;
  paperTitle: string;
  notes: number;
  questions: number;
  formats: number;
  lectures: number;
  chaptersWithContent: number;
  totalItems: number;
}

export const getCachedDetailedCoverage = unstable_cache(
  async (): Promise<{
    byPaper: Record<string, PaperCoverageStats>;
    byCourse: Record<string, CourseCoverageStats>;
    readyPapers: ReadyPaperSummary[];
  }> => {
    if (!hasSupabaseEnv()) {
      return { byPaper: {}, byCourse: {}, readyPapers: [] };
    }
    try {
      const supabase = createPublicClient();
      const [cRes, pRes, chRes, snRes, qRes, fRes, lRes] = await Promise.all([
        supabase
          .from("courses")
          .select("id, slug, short_name, sort_order")
          .eq("published", true)
          .order("sort_order", { ascending: true }),
        supabase
          .from("papers")
          .select("id, course_id, slug, code, title, sort_order")
          .eq("published", true)
          .order("sort_order", { ascending: true }),
        supabase
          .from("chapters")
          .select("id, paper_id")
          .eq("published", true),
        supabase.from("study_notes").select("chapter_id").eq("published", true),
        supabase.from("chapter_questions").select("chapter_id").eq("published", true),
        supabase.from("chapter_formats").select("chapter_id").eq("published", true),
        supabase
          .from("lectures")
          .select("chapter_id")
          .eq("published", true)
          .eq("hidden_by_report", false),
      ]);

      const courses = cRes.error ? [] : (cRes.data ?? []);
      const papers = pRes.error ? [] : (pRes.data ?? []);
      const chapters = chRes.error ? [] : (chRes.data ?? []);

      const courseById = new Map(courses.map((c) => [c.id, c]));
      const chapterToPaper = new Map<string, string>();
      for (const ch of chapters) chapterToPaper.set(ch.id, ch.paper_id);

      const byPaper: Record<string, PaperCoverageStats> = {};
      const chSetsByPaper = new Map<string, Set<string>>();

      const ensure = (paperId: string) => {
        if (!byPaper[paperId]) {
          byPaper[paperId] = {
            notes: 0,
            questions: 0,
            formats: 0,
            lectures: 0,
            chaptersWithContent: 0,
          };
          chSetsByPaper.set(paperId, new Set());
        }
        return byPaper[paperId];
      };

      const bump = (
        rows: Array<{ chapter_id: string }> | null | undefined,
        field: "notes" | "questions" | "formats" | "lectures"
      ) => {
        for (const row of rows ?? []) {
          const paperId = chapterToPaper.get(row.chapter_id);
          if (!paperId) continue;
          const stats = ensure(paperId);
          stats[field] += 1;
          chSetsByPaper.get(paperId)!.add(row.chapter_id);
        }
      };

      bump(snRes.error ? [] : snRes.data, "notes");
      bump(qRes.error ? [] : qRes.data, "questions");
      bump(fRes.error ? [] : fRes.data, "formats");
      bump(lRes.error ? [] : lRes.data, "lectures");

      for (const [paperId, chSet] of chSetsByPaper.entries()) {
        byPaper[paperId].chaptersWithContent = chSet.size;
      }

      const byCourse: Record<string, CourseCoverageStats> = {};
      const readyPapers: ReadyPaperSummary[] = [];

      for (const p of papers) {
        const c = courseById.get(p.course_id);
        if (!c) continue;
        if (!byCourse[c.id]) {
          byCourse[c.id] = {
            notes: 0,
            questions: 0,
            formats: 0,
            lectures: 0,
            papersWithContent: 0,
          };
        }
        const ps = byPaper[p.id];
        if (!ps) continue;
        const totalItems = ps.notes + ps.questions + ps.formats + ps.lectures;
        if (totalItems === 0) continue;

        byCourse[c.id].notes += ps.notes;
        byCourse[c.id].questions += ps.questions;
        byCourse[c.id].formats += ps.formats;
        byCourse[c.id].lectures += ps.lectures;
        byCourse[c.id].papersWithContent += 1;

        readyPapers.push({
          courseId: c.id,
          courseSlug: c.slug,
          courseName: c.short_name,
          paperId: p.id,
          paperSlug: p.slug,
          paperCode: p.code,
          paperTitle: p.title,
          ...ps,
          totalItems,
        });
      }

      readyPapers.sort(
        (a, b) =>
          b.notes - a.notes ||
          b.totalItems - a.totalItems ||
          a.paperTitle.localeCompare(b.paperTitle)
      );

      return { byPaper, byCourse, readyPapers };
    } catch {
      return { byPaper: {}, byCourse: {}, readyPapers: [] };
    }
  },
  ["public-detailed-coverage"],
  { tags: [PUBLIC_CACHE_TAG], revalidate: PUBLIC_REVALIDATE_SECONDS }
);

export interface CachedUpdateSummary {
  id: string;
  slug: string;
  title: string;
  summary: string;
  category: string;
  course_tag: string;
  source_name: string;
  published_at: string | null;
  updated_at: string;
  featured_image_url: string | null;
}

export const getCachedPublishedUpdates = unstable_cache(
  async (
    limit = 60
  ): Promise<{ items: CachedUpdateSummary[]; tableReady: boolean }> => {
    if (!hasSupabaseEnv()) return { items: [], tableReady: false };
    try {
      const supabase = createPublicClient();
      const { data, error } = await supabase
        .from("updates")
        .select(
          "id, slug, title, summary, category, course_tag, source_name, published_at, updated_at, featured_image_url"
        )
        .eq("status", "published")
        .order("published_at", { ascending: false, nullsFirst: false })
        .order("updated_at", { ascending: false })
        .limit(limit);

      if (error) return { items: [], tableReady: false };
      return { items: data ?? [], tableReady: true };
    } catch {
      return { items: [], tableReady: false };
    }
  },
  ["public-updates-list"],
  { tags: [PUBLIC_CACHE_TAG], revalidate: PUBLIC_REVALIDATE_SECONDS }
);

export const getCachedUpdateBySlug = unstable_cache(
  async (
    slug: string
  ): Promise<
    | {
        status: "ok";
        item: {
          id: string;
          slug: string;
          title: string;
          summary: string;
          quick_answer: string;
          body_html: string;
          category: string;
          course_tag: string;
          source_name: string;
          source_url: string;
          published_at: string | null;
          author_name: string;
          seo_title: string;
          seo_description: string;
          faq: unknown;
          key_dates: unknown;
          internal_links: unknown;
          status: "draft" | "published";
          featured_image_url: string | null;
          updated_at: string;
        };
      }
    | { status: "redirect"; redirectTo: string }
    | { status: "not_found" }
  > => {
    if (!hasSupabaseEnv()) return { status: "not_found" };
    try {
      const supabase = createPublicClient();
      const { data, error } = await supabase
        .from("updates")
        .select(
          "id, slug, title, summary, quick_answer, body_html, category, course_tag, source_name, source_url, published_at, author_name, seo_title, seo_description, faq, key_dates, internal_links, status, featured_image_url, updated_at"
        )
        .eq("slug", slug)
        .eq("status", "published")
        .maybeSingle();

      if (error) return { status: "not_found" };
      if (data) return { status: "ok", item: data };

      const { data: red } = await supabase
        .from("update_slug_redirects")
        .select("updates!inner(slug, status)")
        .eq("old_slug", slug)
        .eq("updates.status", "published")
        .maybeSingle();

      if (red) {
        const uObj = Array.isArray(red.updates) ? red.updates[0] : red.updates;
        if (uObj?.slug) {
          return { status: "redirect", redirectTo: `/updates/${uObj.slug}` };
        }
      }
      return { status: "not_found" };
    } catch {
      return { status: "not_found" };
    }
  },
  ["public-update-by-slug"],
  { tags: [PUBLIC_CACHE_TAG], revalidate: PUBLIC_REVALIDATE_SECONDS }
);
