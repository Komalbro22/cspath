import "server-only";
import { isQuizDifficulty, normalizeQuizOptions } from "@/lib/quiz";
import { computeFieldDiff, snapshotForCreate } from "@/lib/audit";
import {
  isFreshnessStatus,
  normalizeAttemptLabel,
  normalizeCoverageNote,
  validateUpdateNotesArray,
} from "@/lib/lectureNotes";
import { sanitizeStudyHtml } from "@/lib/sanitizeStudyNote";
import {
  isUpdateCategory,
  isUpdateCourseTag,
  normalizeFaqItems,
  normalizeInternalLinks,
  normalizeKeyDates,
} from "@/lib/updates";
import {
  isValidHttpUrl,
  isUuid,
  parseTimestampToSeconds,
  parseYouTubeId,
  slugify,
} from "@/lib/validation";
import type { Database } from "@/lib/supabase/types";
import type { ApiScope } from "./scopes";
import type { FieldErrors } from "./helpers";
import type { createAdminClient } from "@/lib/supabase/adminServer";

export const API_RESOURCES = [
  "chapters",
  "notes",
  "study_notes",
  "questions",
  "formats",
  "quiz_questions",
  "lectures",
  "updates",
] as const;

export type ApiResource = (typeof API_RESOURCES)[number];

export function isApiResource(val: string): val is ApiResource {
  return (API_RESOURCES as readonly string[]).includes(val);
}

export function getResourceScope(resource: ApiResource, mode: "read" | "write"): ApiScope {
  return `${resource}:${mode}` as ApiScope;
}

type AdminClient = ReturnType<typeof createAdminClient>;

export interface ListParams {
  search: string;
  chapterId: string;
  paperId: string;
  published: boolean | null;
  freshnessStatus: string;
  includeBody: boolean;
  page: number;
  pageSize: number;
}

export function parseListParams(url: URL): ListParams {
  const sp = url.searchParams;
  const search = (sp.get("search") ?? "").trim().slice(0, 120);
  const chapterId = (sp.get("chapter_id") ?? "").trim();
  const paperId = (sp.get("paper_id") ?? "").trim();
  const pubRaw = sp.get("published");
  const published = pubRaw === "true" ? true : pubRaw === "false" ? false : null;
  const freshnessStatus = (sp.get("freshness_status") ?? "").trim();
  const includeBody = sp.get("include_body") === "true" || sp.get("slim") === "false";
  const page = Math.max(1, Number.parseInt(sp.get("page") ?? "1", 10) || 1);
  const pageSize = Math.max(
    1,
    Math.min(100, Number.parseInt(sp.get("page_size") ?? "25", 10) || 25)
  );
  return { search, chapterId, paperId, published, freshnessStatus, includeBody, page, pageSize };
}

function asStr(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

function asBool(v: unknown): boolean | undefined {
  return typeof v === "boolean" ? v : undefined;
}

function asInt(v: unknown): number | undefined {
  if (typeof v === "number" && Number.isFinite(v)) return Math.round(v);
  return undefined;
}

function asNum(v: unknown): number | undefined {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  return undefined;
}

export interface ApiResult {
  status: number;
  body: Record<string, unknown>;
  chapterIdForRevalidate?: string;
  auditTargetId?: string | null;
  auditTitle?: string;
  auditChanges?: Record<string, unknown>;
  auditSummary?: string;
}

function validationFail(fields: FieldErrors, message = "Validation failed."): ApiResult {
  return {
    status: 422,
    body: {
      error: {
        code: "validation_error",
        message,
        fields,
      },
    },
  };
}

function dbFail(error: { code?: string; message: string }): ApiResult {
  if (error.code === "23505") {
    return {
      status: 409,
      body: { error: { code: "conflict", message: "A record with this unique value already exists." } },
    };
  }
  if (error.code === "23503") {
    return {
      status: 422,
      body: { error: { code: "invalid_reference", message: "Referenced parent ID does not exist." } },
    };
  }
  return {
    status: 500,
    body: { error: { code: "db_error", message: error.message } },
  };
}

/* ============================ TABLE RESOLVER ============================ */

function tableName(resource: ApiResource) {
  if (resource === "questions") return "chapter_questions";
  if (resource === "formats") return "chapter_formats";
  return resource;
}

/* ============================ LIST ============================ */

export async function listResource(
  admin: AdminClient,
  resource: ApiResource,
  params: ListParams
): Promise<ApiResult> {
  const from = (params.page - 1) * params.pageSize;
  const to = from + params.pageSize - 1;

  const slimSelects: Record<ApiResource, string> = {
    chapters: "id, paper_id, slug, title, effort_hours, weightage, sort_order, published, updated_at",
    notes: "id, chapter_id, title, source_url, author, sort_order, published, updated_at",
    study_notes: "id, chapter_id, title, summary, published, updated_at",
    questions: "id, chapter_id, source, attempt, sort_order, published, updated_at",
    formats: "id, chapter_id, title, summary, sort_order, published, updated_at",
    quiz_questions: "id, chapter_id, difficulty, marks, source, sort_order, published, updated_at",
    lectures: "id, chapter_id, title, youtube_id, faculty, duration_minutes, start_seconds, end_seconds, freshness_status, attempt_label, coverage_note, update_notes, sort_order, published, updated_at",
    updates: "id, slug, title, summary, category, course_tag, source_name, source_url, status, published_at, updated_at",
  };

  const selectCols = params.includeBody ? "*" : slimSelects[resource];
  const tbl = tableName(resource);

  let q = admin
    .from(tbl as "chapters")
    .select(selectCols, { count: "exact" })
    .order("updated_at", { ascending: false })
    .range(from, to);

  if (params.published !== null) {
    if (resource === "updates") {
      q = q.eq("status" as never, params.published ? "published" : "draft");
    } else {
      q = q.eq("published", params.published);
    }
  }
  if (resource === "chapters" && params.paperId && isUuid(params.paperId)) {
    q = q.eq("paper_id", params.paperId);
  }
  if (resource === "lectures" && params.freshnessStatus) {
    if (!isFreshnessStatus(params.freshnessStatus)) {
      return validationFail({
        freshness_status:
          "Must be one of: latest, mostly_latest, outdated_points, unknown.",
      });
    }
    q = q.eq("freshness_status" as never, params.freshnessStatus);
  }
  if (resource !== "chapters" && resource !== "updates" && params.chapterId && isUuid(params.chapterId)) {
    q = q.eq("chapter_id" as never, params.chapterId);
  }
  if (params.search) {
    const safe = params.search.replace(/[,()%]/g, " ").trim();
    if (safe) {
      if (
        resource === "chapters" ||
        resource === "notes" ||
        resource === "study_notes" ||
        resource === "formats" ||
        resource === "lectures" ||
        resource === "updates"
      ) {
        q = q.ilike("title", `%${safe}%`);
      } else if (resource === "questions" || resource === "quiz_questions") {
        q = q.ilike("question_html" as never, `%${safe}%`);
      }
    }
  }

  const { data, count, error } = await q;
  if (error) return dbFail(error);

  return {
    status: 200,
    body: {
      resource,
      slim: !params.includeBody,
      page: params.page,
      page_size: params.pageSize,
      total: count ?? 0,
      items: data ?? [],
    },
  };
}

/* ============================ GET BY ID ============================ */

export async function getResourceById(
  admin: AdminClient,
  resource: ApiResource,
  id: string
): Promise<ApiResult> {
  if (!isUuid(id)) {
    return validationFail({ id: "Must be a valid UUID." });
  }
  const tbl = tableName(resource);
  const { data, error } = await admin
    .from(tbl as "chapters")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) return dbFail(error);
  if (!data) {
    return {
      status: 404,
      body: { error: { code: "not_found", message: `${resource} item not found.` } },
    };
  }
  return { status: 200, body: { resource, item: data } };
}

/* ============================ CREATE (POST) ============================ */

export async function createResource(
  admin: AdminClient,
  resource: ApiResource,
  body: Record<string, unknown>,
  actorUserId: string | null
): Promise<ApiResult> {
  const fields: FieldErrors = {};

  if (resource === "chapters") {
    const paperId = asStr(body.paper_id);
    const title = asStr(body.title);
    const rawSlug = asStr(body.slug) || title;
    const slug = slugify(rawSlug);
    const effortHours = asNum(body.effort_hours) ?? 3;
    const weightage = asNum(body.weightage) ?? 0;
    const sortOrder = asInt(body.sort_order) ?? 0;
    const published = asBool(body.published) ?? false;

    if (!isUuid(paperId)) fields.paper_id = "Valid paper UUID is required.";
    if (title.length < 2 || title.length > 200) fields.title = "Title must be 2–200 characters.";
    if (!slug) fields.slug = "Could not derive a valid slug.";
    if (effortHours <= 0 || effortHours > 100) fields.effort_hours = "Must be between 0.1 and 100.";
    if (weightage < 0 || weightage > 100) fields.weightage = "Must be between 0 and 100.";
    if (Object.keys(fields).length) return validationFail(fields);

    const { data, error } = await admin
      .from("chapters")
      .insert({ paper_id: paperId, title, slug, effort_hours: effortHours, weightage, sort_order: sortOrder, published })
      .select("*")
      .single();
    if (error) return dbFail(error);
    return {
      status: 201,
      body: { resource, item: data },
      chapterIdForRevalidate: data.id,
      auditTargetId: data.id,
      auditSummary: `Created chapter "${title}" (${published ? "published" : "draft"})`,
    };
  }

  if (resource === "updates") {
    const title = asStr(body.title);
    const slug = slugify(asStr(body.slug) || title);
    const summary = asStr(body.summary).slice(0, 360);
    const quickAnswer = asStr(body.quick_answer).slice(0, 600);
    const bodyHtml = sanitizeStudyHtml(asStr(body.body_html || body.raw_html));
    const category = asStr(body.category);
    const courseTag = asStr(body.course_tag || "all").toLowerCase();
    const sourceName = asStr(body.source_name || "ICSI").slice(0, 120);
    const sourceUrl = asStr(body.source_url);
    const authorName = asStr(body.author_name || "CS Path Editorial").slice(0, 120);
    const seoTitle = asStr(body.seo_title).slice(0, 75);
    const seoDescription = asStr(body.seo_description).slice(0, 180);
    const status = body.status === "published" ? "published" : "draft";
    const imgUrl = asStr(body.featured_image_url);

    if (title.length < 5 || title.length > 180) fields.title = "Title must be 5–180 characters.";
    if (!slug) fields.slug = "Could not derive a valid slug.";
    if (!bodyHtml) fields.body_html = "Article HTML body is required and must contain allowed tags.";
    if (!isUpdateCategory(category)) {
      fields.category =
        "Must be one of: ICSI Announcements, Exam Dates, Registration & Forms, Results, Syllabus & Amendments, Student Guides.";
    }
    if (!isUpdateCourseTag(courseTag)) {
      fields.course_tag = "Must be one of: all, cseet, executive, professional.";
    }
    if (!isValidHttpUrl(sourceUrl)) {
      fields.source_url = "Official source URL (https://...) is mandatory.";
    }
    if (imgUrl && !isValidHttpUrl(imgUrl)) {
      fields.featured_image_url = "Must be a valid http(s) URL.";
    }
    if (Object.keys(fields).length) return validationFail(fields);

    const faq = normalizeFaqItems(body.faq);
    const keyDates = normalizeKeyDates(body.key_dates);
    const internalLinks = normalizeInternalLinks(body.internal_links);

    const { data, error } = await admin
      .from("updates")
      .insert({
        slug,
        title,
        summary,
        quick_answer: quickAnswer,
        body_html: bodyHtml,
        category,
        course_tag: courseTag,
        source_name: sourceName || "ICSI",
        source_url: sourceUrl,
        author_name: authorName || "CS Path Editorial",
        seo_title: seoTitle,
        seo_description: seoDescription,
        faq: faq as unknown as Database["public"]["Tables"]["updates"]["Insert"]["faq"],
        key_dates: keyDates as unknown as Database["public"]["Tables"]["updates"]["Insert"]["key_dates"],
        internal_links: internalLinks as unknown as Database["public"]["Tables"]["updates"]["Insert"]["internal_links"],
        status,
        published_at: status === "published" ? new Date().toISOString() : null,
        featured_image_url: imgUrl || null,
        created_by: actorUserId,
      })
      .select("*")
      .single();

    if (error) return dbFail(error);
    return {
      status: 201,
      body: { resource, item: data },
      auditTargetId: data.id,
      auditSummary: `Created update "${title}" (${status})`,
    };
  }

  const chapterId = asStr(body.chapter_id);
  if (!isUuid(chapterId)) fields.chapter_id = "Valid chapter UUID is required.";

  if (resource === "notes") {
    const title = asStr(body.title);
    const sourceUrl = asStr(body.source_url);
    const author = asStr(body.author).slice(0, 120);
    const sortOrder = asInt(body.sort_order) ?? 0;
    const published = asBool(body.published) ?? false;

    if (title.length < 2 || title.length > 200) fields.title = "Title must be 2–200 characters.";
    if (!isValidHttpUrl(sourceUrl)) fields.source_url = "Must be a valid http(s) URL.";
    if (Object.keys(fields).length) return validationFail(fields);

    const { data, error } = await admin
      .from("notes")
      .insert({ chapter_id: chapterId, title, source_url: sourceUrl, author, sort_order: sortOrder, published })
      .select("*")
      .single();
    if (error) return dbFail(error);
    return {
      status: 201,
      body: { resource, item: data },
      chapterIdForRevalidate: chapterId,
      auditTargetId: data.id,
      auditSummary: `Created note link "${title}" (${published ? "published" : "draft"})`,
    };
  }

  if (resource === "study_notes") {
    const title = asStr(body.title);
    const summary = asStr(body.summary).slice(0, 320);
    const rawHtml = asStr(body.raw_html || body.sanitized_html);
    const published = asBool(body.published) ?? false;

    if (title.length < 3 || title.length > 160) fields.title = "Title must be 3–160 characters.";
    const sanitized = rawHtml ? sanitizeStudyHtml(rawHtml) : "";
    if (!sanitized) fields.raw_html = "Study note HTML is required and must contain allowed tags.";
    if (Object.keys(fields).length) return validationFail(fields);

    const { data, error } = await admin
      .from("study_notes")
      .upsert(
        { chapter_id: chapterId, title, summary, sanitized_html: sanitized, published, updated_by: actorUserId },
        { onConflict: "chapter_id" }
      )
      .select("*")
      .single();
    if (error) return dbFail(error);
    return {
      status: 201,
      body: { resource, item: data },
      chapterIdForRevalidate: chapterId,
      auditTargetId: data.id,
      auditSummary: `Upserted study note "${title}" (${published ? "published" : "draft"})`,
    };
  }

  if (resource === "questions") {
    const qHtml = sanitizeStudyHtml(asStr(body.question_html));
    const aHtml = sanitizeStudyHtml(asStr(body.answer_html));
    const source = asStr(body.source).slice(0, 120);
    const attempt = asStr(body.attempt).slice(0, 60);
    const sortOrder = asInt(body.sort_order) ?? 0;
    const published = asBool(body.published) ?? false;

    if (!qHtml) fields.question_html = "Question HTML is required.";
    if (!aHtml) fields.answer_html = "Answer HTML is required.";
    if (Object.keys(fields).length) return validationFail(fields);

    const { data, error } = await admin
      .from("chapter_questions")
      .insert({
        chapter_id: chapterId,
        question_html: qHtml,
        answer_html: aHtml,
        source,
        attempt,
        sort_order: sortOrder,
        published,
        updated_by: actorUserId,
      })
      .select("*")
      .single();
    if (error) return dbFail(error);
    return {
      status: 201,
      body: { resource, item: data },
      chapterIdForRevalidate: chapterId,
      auditTargetId: data.id,
      auditSummary: `Created practice question (${published ? "published" : "draft"})`,
    };
  }

  if (resource === "quiz_questions") {
    const qHtml = sanitizeStudyHtml(asStr(body.question_html));
    const opts = normalizeQuizOptions(body.options);
    const correctIndex = asInt(body.correct_index);
    const explanationHtml = asStr(body.explanation_html)
      ? sanitizeStudyHtml(asStr(body.explanation_html))
      : "";
    const diffRaw = asStr(body.difficulty || "medium").toLowerCase();
    const difficulty = isQuizDifficulty(diffRaw) ? diffRaw : "medium";
    const marks = asInt(body.marks) ?? 1;
    const source = asStr(body.source).slice(0, 120);
    const sortOrder = asInt(body.sort_order) ?? 0;
    const published = asBool(body.published) ?? false;

    if (!qHtml) fields.question_html = "Question text/HTML is required.";
    if (!opts) fields.options = "Exactly 4 non-empty option strings are required.";
    if (correctIndex === undefined || correctIndex < 0 || correctIndex > 3) {
      fields.correct_index = "Must be an integer from 0 to 3.";
    }
    if (marks < 1 || marks > 5) fields.marks = "Must be between 1 and 5.";
    if (Object.keys(fields).length) return validationFail(fields);

    const { data, error } = await admin
      .from("quiz_questions")
      .insert({
        chapter_id: chapterId,
        question_html: qHtml,
        options: opts!,
        correct_index: correctIndex!,
        explanation_html: explanationHtml,
        difficulty,
        marks,
        source,
        sort_order: sortOrder,
        published,
        created_by: actorUserId,
      })
      .select("*")
      .single();
    if (error) return dbFail(error);
    return {
      status: 201,
      body: { resource, item: data },
      chapterIdForRevalidate: chapterId,
      auditTargetId: data.id,
      auditSummary: `Created quiz MCQ (${published ? "published" : "draft"})`,
    };
  }

  if (resource === "formats") {
    const title = asStr(body.title);
    const summary = asStr(body.summary).slice(0, 320);
    const rawHtml = asStr(body.raw_html || body.sanitized_html);
    const sortOrder = asInt(body.sort_order) ?? 0;
    const published = asBool(body.published) ?? false;

    if (title.length < 3 || title.length > 160) fields.title = "Title must be 3–160 characters.";
    const sanitized = rawHtml ? sanitizeStudyHtml(rawHtml) : "";
    if (!sanitized) fields.raw_html = "Format HTML is required and must contain allowed tags.";
    if (Object.keys(fields).length) return validationFail(fields);

    const { data, error } = await admin
      .from("chapter_formats")
      .insert({
        chapter_id: chapterId,
        title,
        summary,
        sanitized_html: sanitized,
        sort_order: sortOrder,
        published,
        updated_by: actorUserId,
      })
      .select("*")
      .single();
    if (error) return dbFail(error);
    return {
      status: 201,
      body: { resource, item: data },
      chapterIdForRevalidate: chapterId,
      auditTargetId: data.id,
      auditSummary: `Created format "${title}" (${published ? "published" : "draft"})`,
    };
  }

  // lectures
  const title = asStr(body.title);
  const youtubeInput = asStr(body.youtube_url || body.youtube_id);
  const youtubeId = parseYouTubeId(youtubeInput);
  const faculty = asStr(body.faculty).slice(0, 120);
  const startRaw = body.start_seconds ?? body.start_time;
  const endRaw = body.end_seconds ?? body.end_time;
  const startSeconds =
    typeof startRaw === "number"
      ? Math.max(0, Math.round(startRaw))
      : typeof startRaw === "string" && startRaw.trim()
        ? parseTimestampToSeconds(startRaw)
        : null;
  const endSeconds =
    typeof endRaw === "number"
      ? Math.max(0, Math.round(endRaw))
      : typeof endRaw === "string" && endRaw.trim()
        ? parseTimestampToSeconds(endRaw)
        : null;
  const durationMinutes =
    asInt(body.duration_minutes) ??
    (startSeconds !== null && endSeconds !== null && endSeconds > startSeconds
      ? Math.max(1, Math.round((endSeconds - startSeconds) / 60))
      : null);
  const sortOrder = asInt(body.sort_order) ?? 0;
  const published = asBool(body.published) ?? false;

  let freshnessStatus: "latest" | "mostly_latest" | "outdated_points" | "unknown" = "unknown";
  if (body.freshness_status !== undefined) {
    if (!isFreshnessStatus(body.freshness_status)) {
      fields.freshness_status =
        "Must be one of: latest, mostly_latest, outdated_points, unknown.";
    } else {
      freshnessStatus = body.freshness_status;
    }
  }
  const attemptLabel =
    body.attempt_label !== undefined ? normalizeAttemptLabel(body.attempt_label) : null;
  const coverageNote =
    body.coverage_note !== undefined ? normalizeCoverageNote(body.coverage_note) : "";
  let updateNotes: Database["public"]["Tables"]["lectures"]["Insert"]["update_notes"] = [];
  if (body.update_notes !== undefined) {
    const validatedNotes = validateUpdateNotesArray(body.update_notes);
    if (!validatedNotes.ok) {
      Object.assign(fields, validatedNotes.errors);
    } else {
      updateNotes = validatedNotes.notes as unknown as Database["public"]["Tables"]["lectures"]["Insert"]["update_notes"];
    }
  }

  if (title.length < 2 || title.length > 200) fields.title = "Title must be 2–200 characters.";
  if (!youtubeId) fields.youtube_url = "Valid YouTube URL or 11-char video ID is required.";
  if (startSeconds !== null && endSeconds !== null && endSeconds <= startSeconds) {
    fields.end_seconds = "End time must be greater than start time.";
  }
  if (Object.keys(fields).length) return validationFail(fields);

  const { data, error } = await admin
    .from("lectures")
    .insert({
      chapter_id: chapterId,
      title,
      youtube_id: youtubeId!,
      faculty,
      duration_minutes: durationMinutes,
      start_seconds: startSeconds,
      end_seconds: endSeconds,
      freshness_status: freshnessStatus,
      attempt_label: attemptLabel,
      coverage_note: coverageNote,
      update_notes: updateNotes,
      sort_order: sortOrder,
      published,
    })
    .select("*")
    .single();
  if (error) return dbFail(error);
  return {
    status: 201,
    body: { resource, item: data },
    chapterIdForRevalidate: chapterId,
    auditTargetId: data.id,
    auditTitle: title,
    auditChanges: snapshotForCreate(data as unknown as Record<string, unknown>),
    auditSummary: `Created lecture "${title}" (${published ? "published" : "draft"})`,
  };
}

/* ============================ UPDATE (PATCH) ============================ */

export async function patchResource(
  admin: AdminClient,
  resource: ApiResource,
  id: string,
  body: Record<string, unknown>,
  actorUserId: string | null
): Promise<ApiResult> {
  if (!isUuid(id)) return validationFail({ id: "Must be a valid UUID." });
  const fields: FieldErrors = {};

  if (resource === "updates") {
    const patch: Database["public"]["Tables"]["updates"]["Update"] = {};
    if (body.title !== undefined) {
      const t = asStr(body.title);
      if (t.length < 5 || t.length > 180) fields.title = "Title must be 5–180 characters.";
      else patch.title = t;
    }
    if (body.slug !== undefined) {
      const s = slugify(asStr(body.slug));
      if (!s) fields.slug = "Invalid slug.";
      else patch.slug = s;
    }
    if (body.summary !== undefined) patch.summary = asStr(body.summary).slice(0, 360);
    if (body.quick_answer !== undefined) patch.quick_answer = asStr(body.quick_answer).slice(0, 600);
    if (body.body_html !== undefined || body.raw_html !== undefined) {
      const cleaned = sanitizeStudyHtml(asStr(body.body_html ?? body.raw_html));
      if (!cleaned) fields.body_html = "Cannot be empty after HTML sanitization.";
      else patch.body_html = cleaned;
    }
    if (body.category !== undefined) {
      const c = asStr(body.category);
      if (!isUpdateCategory(c)) fields.category = "Invalid update category.";
      else patch.category = c;
    }
    if (body.course_tag !== undefined) {
      const ct = asStr(body.course_tag).toLowerCase();
      if (!isUpdateCourseTag(ct)) fields.course_tag = "Must be all, cseet, executive, or professional.";
      else patch.course_tag = ct;
    }
    if (body.source_name !== undefined) patch.source_name = asStr(body.source_name).slice(0, 120) || "ICSI";
    if (body.source_url !== undefined) {
      const u = asStr(body.source_url);
      if (!isValidHttpUrl(u)) fields.source_url = "Must be a valid http(s) URL.";
      else patch.source_url = u;
    }
    if (body.author_name !== undefined) patch.author_name = asStr(body.author_name).slice(0, 120);
    if (body.seo_title !== undefined) patch.seo_title = asStr(body.seo_title).slice(0, 75);
    if (body.seo_description !== undefined) patch.seo_description = asStr(body.seo_description).slice(0, 180);
    if (body.faq !== undefined) {
      patch.faq = normalizeFaqItems(body.faq) as unknown as Database["public"]["Tables"]["updates"]["Update"]["faq"];
    }
    if (body.key_dates !== undefined) {
      patch.key_dates = normalizeKeyDates(body.key_dates) as unknown as Database["public"]["Tables"]["updates"]["Update"]["key_dates"];
    }
    if (body.internal_links !== undefined) {
      patch.internal_links = normalizeInternalLinks(body.internal_links) as unknown as Database["public"]["Tables"]["updates"]["Update"]["internal_links"];
    }
    if (body.featured_image_url !== undefined) {
      const img = asStr(body.featured_image_url);
      if (img && !isValidHttpUrl(img)) fields.featured_image_url = "Must be a valid http(s) URL.";
      else patch.featured_image_url = img || null;
    }
    if (body.status !== undefined) {
      if (body.status !== "draft" && body.status !== "published") {
        fields.status = "Must be draft or published.";
      } else {
        patch.status = body.status;
      }
    }
    if (Object.keys(fields).length) return validationFail(fields);
    if (Object.keys(patch).length === 0) return validationFail({ body: "No valid fields to update." });

    const { data: current } = await admin
      .from("updates")
      .select("slug, status, published_at")
      .eq("id", id)
      .maybeSingle();

    if (!current) {
      return { status: 404, body: { error: { code: "not_found", message: "Update not found." } } };
    }

    if (current.status === "published" && typeof patch.slug === "string" && current.slug !== patch.slug) {
      await admin.from("update_slug_redirects").upsert(
        { old_slug: current.slug, update_id: id },
        { onConflict: "old_slug" }
      );
    }
    if (patch.status === "published" && !current.published_at) {
      patch.published_at = new Date().toISOString();
    }

    const { data, error } = await admin.from("updates").update(patch).eq("id", id).select("*").single();
    if (error) return dbFail(error);
    return {
      status: 200,
      body: { resource, item: data },
      auditTargetId: data.id,
      auditSummary: `Updated announcement "${data.title}"`,
    };
  }

  if (resource === "chapters") {
    const patch: Database["public"]["Tables"]["chapters"]["Update"] = {};
    if (body.title !== undefined) {
      const t = asStr(body.title);
      if (t.length < 2 || t.length > 200) fields.title = "Title must be 2–200 characters.";
      else patch.title = t;
    }
    if (body.slug !== undefined) {
      const s = slugify(asStr(body.slug));
      if (!s) fields.slug = "Invalid slug.";
      else patch.slug = s;
    }
    if (body.effort_hours !== undefined) {
      const h = asNum(body.effort_hours);
      if (h === undefined || h <= 0 || h > 100) fields.effort_hours = "Must be between 0.1 and 100.";
      else patch.effort_hours = h;
    }
    if (body.weightage !== undefined) {
      const w = asNum(body.weightage);
      if (w === undefined || w < 0 || w > 100) fields.weightage = "Must be between 0 and 100.";
      else patch.weightage = w;
    }
    if (body.sort_order !== undefined) {
      const s = asInt(body.sort_order);
      if (s === undefined) fields.sort_order = "Must be an integer.";
      else patch.sort_order = s;
    }
    if (body.published !== undefined) {
      const p = asBool(body.published);
      if (p === undefined) fields.published = "Must be boolean.";
      else patch.published = p;
    }
    if (Object.keys(fields).length) return validationFail(fields);
    if (Object.keys(patch).length === 0) return validationFail({ body: "No valid fields to update." });

    // Preserve old URL redirect if a published chapter's slug changes.
    if (typeof patch.slug === "string") {
      const { data: current } = await admin
        .from("chapters")
        .select("paper_id, slug, published")
        .eq("id", id)
        .maybeSingle();
      if (current && current.published && current.slug !== patch.slug) {
        await admin.from("chapter_slug_redirects").upsert(
          {
            paper_id: current.paper_id,
            old_slug: current.slug,
            chapter_id: id,
          },
          { onConflict: "paper_id,old_slug" }
        );
      }
    }

    const { data, error } = await admin.from("chapters").update(patch).eq("id", id).select("*").maybeSingle();
    if (error) return dbFail(error);
    if (!data) return { status: 404, body: { error: { code: "not_found", message: "Chapter not found." } } };
    return {
      status: 200,
      body: { resource, item: data },
      chapterIdForRevalidate: data.id,
      auditTargetId: data.id,
      auditSummary: `Updated chapter "${data.title}"`,
    };
  }

  if (resource === "notes") {
    const patch: Database["public"]["Tables"]["notes"]["Update"] = {};
    if (body.title !== undefined) {
      const t = asStr(body.title);
      if (t.length < 2 || t.length > 200) fields.title = "Title must be 2–200 characters.";
      else patch.title = t;
    }
    if (body.source_url !== undefined) {
      const u = asStr(body.source_url);
      if (!isValidHttpUrl(u)) fields.source_url = "Must be a valid http(s) URL.";
      else patch.source_url = u;
    }
    if (body.author !== undefined) patch.author = asStr(body.author).slice(0, 120);
    if (body.sort_order !== undefined && asInt(body.sort_order) !== undefined) patch.sort_order = asInt(body.sort_order);
    if (body.published !== undefined && asBool(body.published) !== undefined) patch.published = asBool(body.published);
    if (Object.keys(fields).length) return validationFail(fields);
    if (Object.keys(patch).length === 0) return validationFail({ body: "No valid fields to update." });

    const { data, error } = await admin.from("notes").update(patch).eq("id", id).select("*").maybeSingle();
    if (error) return dbFail(error);
    if (!data) return { status: 404, body: { error: { code: "not_found", message: "Note not found." } } };
    return { status: 200, body: { resource, item: data }, chapterIdForRevalidate: data.chapter_id, auditTargetId: data.id, auditSummary: `Updated note "${data.title}"` };
  }

  if (resource === "study_notes") {
    const patch: Database["public"]["Tables"]["study_notes"]["Update"] = { updated_by: actorUserId };
    if (body.title !== undefined) {
      const t = asStr(body.title);
      if (t.length < 3 || t.length > 160) fields.title = "Title must be 3–160 characters.";
      else patch.title = t;
    }
    if (body.summary !== undefined) patch.summary = asStr(body.summary).slice(0, 320);
    if (body.raw_html !== undefined || body.sanitized_html !== undefined) {
      const cleaned = sanitizeStudyHtml(asStr(body.raw_html ?? body.sanitized_html));
      if (!cleaned) fields.raw_html = "Empty after HTML sanitization.";
      else patch.sanitized_html = cleaned;
    }
    if (body.published !== undefined && asBool(body.published) !== undefined) patch.published = asBool(body.published);
    if (Object.keys(fields).length) return validationFail(fields);

    const { data, error } = await admin.from("study_notes").update(patch).eq("id", id).select("*").maybeSingle();
    if (error) return dbFail(error);
    if (!data) return { status: 404, body: { error: { code: "not_found", message: "Study note not found." } } };
    return { status: 200, body: { resource, item: data }, chapterIdForRevalidate: data.chapter_id, auditTargetId: data.id, auditSummary: `Updated study note "${data.title}"` };
  }

  if (resource === "questions") {
    const patch: Database["public"]["Tables"]["chapter_questions"]["Update"] = { updated_by: actorUserId };
    if (body.question_html !== undefined) {
      const q = sanitizeStudyHtml(asStr(body.question_html));
      if (!q) fields.question_html = "Cannot be empty after sanitization.";
      else patch.question_html = q;
    }
    if (body.answer_html !== undefined) {
      const a = sanitizeStudyHtml(asStr(body.answer_html));
      if (!a) fields.answer_html = "Cannot be empty after sanitization.";
      else patch.answer_html = a;
    }
    if (body.source !== undefined) patch.source = asStr(body.source).slice(0, 120);
    if (body.attempt !== undefined) patch.attempt = asStr(body.attempt).slice(0, 60);
    if (body.sort_order !== undefined && asInt(body.sort_order) !== undefined) patch.sort_order = asInt(body.sort_order);
    if (body.published !== undefined && asBool(body.published) !== undefined) patch.published = asBool(body.published);
    if (Object.keys(fields).length) return validationFail(fields);

    const { data, error } = await admin.from("chapter_questions").update(patch).eq("id", id).select("*").maybeSingle();
    if (error) return dbFail(error);
    if (!data) return { status: 404, body: { error: { code: "not_found", message: "Question not found." } } };
    return { status: 200, body: { resource, item: data }, chapterIdForRevalidate: data.chapter_id, auditTargetId: data.id, auditSummary: "Updated practice question" };
  }

  if (resource === "formats") {
    const patch: Database["public"]["Tables"]["chapter_formats"]["Update"] = { updated_by: actorUserId };
    if (body.title !== undefined) {
      const t = asStr(body.title);
      if (t.length < 3 || t.length > 160) fields.title = "Title must be 3–160 characters.";
      else patch.title = t;
    }
    if (body.summary !== undefined) patch.summary = asStr(body.summary).slice(0, 320);
    if (body.raw_html !== undefined || body.sanitized_html !== undefined) {
      const cleaned = sanitizeStudyHtml(asStr(body.raw_html ?? body.sanitized_html));
      if (!cleaned) fields.raw_html = "Cannot be empty after HTML sanitization.";
      else patch.sanitized_html = cleaned;
    }
    if (body.sort_order !== undefined && asInt(body.sort_order) !== undefined) patch.sort_order = asInt(body.sort_order);
    if (body.published !== undefined && asBool(body.published) !== undefined) patch.published = asBool(body.published);
    if (Object.keys(fields).length) return validationFail(fields);

    const { data, error } = await admin.from("chapter_formats").update(patch).eq("id", id).select("*").maybeSingle();
    if (error) return dbFail(error);
    if (!data) return { status: 404, body: { error: { code: "not_found", message: "Format not found." } } };
    return { status: 200, body: { resource, item: data }, chapterIdForRevalidate: data.chapter_id, auditTargetId: data.id, auditSummary: `Updated format "${data.title}"` };
  }

  if (resource === "quiz_questions") {
    const patch: Database["public"]["Tables"]["quiz_questions"]["Update"] = {};
    if (body.question_html !== undefined) {
      const q = sanitizeStudyHtml(asStr(body.question_html));
      if (!q) fields.question_html = "Cannot be empty.";
      else patch.question_html = q;
    }
    if (body.options !== undefined) {
      const opts = normalizeQuizOptions(body.options);
      if (!opts) fields.options = "Exactly 4 non-empty option strings required.";
      else patch.options = opts;
    }
    if (body.correct_index !== undefined) {
      const c = asInt(body.correct_index);
      if (c === undefined || c < 0 || c > 3) fields.correct_index = "Must be 0–3.";
      else patch.correct_index = c;
    }
    if (body.explanation_html !== undefined) {
      patch.explanation_html = asStr(body.explanation_html)
        ? sanitizeStudyHtml(asStr(body.explanation_html))
        : "";
    }
    if (body.difficulty !== undefined) {
      const d = asStr(body.difficulty).toLowerCase();
      if (!isQuizDifficulty(d)) fields.difficulty = "Must be easy, medium, or hard.";
      else patch.difficulty = d;
    }
    if (body.marks !== undefined) {
      const m = asInt(body.marks);
      if (m === undefined || m < 1 || m > 5) fields.marks = "Must be 1–5.";
      else patch.marks = m;
    }
    if (body.source !== undefined) patch.source = asStr(body.source).slice(0, 120);
    if (body.sort_order !== undefined && asInt(body.sort_order) !== undefined) patch.sort_order = asInt(body.sort_order);
    if (body.published !== undefined && asBool(body.published) !== undefined) patch.published = asBool(body.published);
    if (Object.keys(fields).length) return validationFail(fields);
    if (Object.keys(patch).length === 0) return validationFail({ body: "No valid fields to update." });

    const { data, error } = await admin.from("quiz_questions").update(patch).eq("id", id).select("*").maybeSingle();
    if (error) return dbFail(error);
    if (!data) return { status: 404, body: { error: { code: "not_found", message: "Quiz question not found." } } };
    return { status: 200, body: { resource, item: data }, chapterIdForRevalidate: data.chapter_id, auditTargetId: data.id, auditSummary: "Updated quiz MCQ" };
  }

  // lectures
  const patch: Database["public"]["Tables"]["lectures"]["Update"] = {};
  if (body.title !== undefined) {
    const t = asStr(body.title);
    if (t.length < 2 || t.length > 200) fields.title = "Title must be 2–200 characters.";
    else patch.title = t;
  }
  if (body.youtube_url !== undefined || body.youtube_id !== undefined) {
    const yid = parseYouTubeId(asStr(body.youtube_url ?? body.youtube_id));
    if (!yid) fields.youtube_url = "Valid YouTube URL or 11-char ID required.";
    else patch.youtube_id = yid;
  }
  if (body.faculty !== undefined) patch.faculty = asStr(body.faculty).slice(0, 120);
  if (body.duration_minutes !== undefined) patch.duration_minutes = asInt(body.duration_minutes) ?? null;
  if (body.start_seconds !== undefined) patch.start_seconds = asInt(body.start_seconds) ?? null;
  if (body.end_seconds !== undefined) patch.end_seconds = asInt(body.end_seconds) ?? null;
  if (body.sort_order !== undefined && asInt(body.sort_order) !== undefined) patch.sort_order = asInt(body.sort_order);
  if (body.published !== undefined && asBool(body.published) !== undefined) patch.published = asBool(body.published);
  if (body.freshness_status !== undefined) {
    if (!isFreshnessStatus(body.freshness_status)) {
      fields.freshness_status =
        "Must be one of: latest, mostly_latest, outdated_points, unknown.";
    } else {
      patch.freshness_status = body.freshness_status;
    }
  }
  if (body.attempt_label !== undefined) {
    patch.attempt_label =
      body.attempt_label === null ? null : normalizeAttemptLabel(body.attempt_label);
  }
  if (body.coverage_note !== undefined) {
    patch.coverage_note = normalizeCoverageNote(body.coverage_note);
  }
  if (body.update_notes !== undefined) {
    const validatedNotes = validateUpdateNotesArray(body.update_notes);
    if (!validatedNotes.ok) {
      Object.assign(fields, validatedNotes.errors);
    } else {
      patch.update_notes = validatedNotes.notes as unknown as Database["public"]["Tables"]["lectures"]["Update"]["update_notes"];
    }
  }
  if (Object.keys(fields).length) return validationFail(fields);
  if (Object.keys(patch).length === 0) return validationFail({ body: "No valid fields to update." });

  const { data: before } = await admin.from("lectures").select("*").eq("id", id).maybeSingle();
  const { data, error } = await admin.from("lectures").update(patch).eq("id", id).select("*").maybeSingle();
  if (error) return dbFail(error);
  if (!data) return { status: 404, body: { error: { code: "not_found", message: "Lecture not found." } } };
  return {
    status: 200,
    body: { resource, item: data },
    chapterIdForRevalidate: data.chapter_id,
    auditTargetId: data.id,
    auditTitle: data.title,
    auditChanges: computeFieldDiff(
      before as unknown as Record<string, unknown> | null,
      data as unknown as Record<string, unknown>
    ),
    auditSummary: `Updated lecture "${data.title}"`,
  };
}
