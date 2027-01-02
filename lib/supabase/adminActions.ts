"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { createClient } from "./server";
import { recordUserAuditLog } from "./audit";
import { PUBLIC_CACHE_TAG } from "./publicCache";
import { computeFieldDiff, snapshotForCreate, snapshotForDelete } from "@/lib/audit";
import {
  isFreshnessStatus,
  normalizeAttemptLabel,
  normalizeCoverageNote,
  validateUpdateNotesArray,
  type FreshnessStatus,
} from "@/lib/lectureNotes";
import { fetchYouTubeDurationSeconds } from "@/lib/youtubeMeta";
import type { Json } from "./types";
import {
  isUuid,
  isValidHttpUrl,
  parseTimestampToSeconds,
  parseYouTubeId,
  parseYouTubeStartSeconds,
  slugify,
} from "@/lib/validation";

export type ActionResult = { error?: string; ok?: boolean; message?: string };

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Authentication required. Please sign in again.");
  }

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role, full_name")
    .eq("id", user.id)
    .maybeSingle();

  if (error || !profile || profile.role !== "admin") {
    throw new Error("Admin access required.");
  }

  return { supabase, user, actorName: profile.full_name || user.email || "Admin" };
}

function formatDbError(err: { code?: string; message: string }, context = ""): string {
  if (err.code === "23505") {
    if (err.message.includes("code")) {
      return `A paper with this generated code already exists in this course. Pick a different number or option.`;
    }
    if (err.message.includes("slug")) {
      return `An item with this URL slug already exists. Change the title or slug.`;
    }
    if (err.message.includes("paper_number")) {
      return `An elective slot already exists for that paper number in this course.`;
    }
    return `A duplicate record already exists${context ? ` (${context})` : ""}.`;
  }
  if (err.code === "23503") {
    return "Cannot delete this item because students or other records still reference it. Unpublish it instead.";
  }
  if (err.code === "42501") {
    return "Permission denied. Admin role required.";
  }
  return err.message;
}

function revalidateAll(extraPaths: string[] = []) {
  revalidateTag(PUBLIC_CACHE_TAG, { expire: 0 });
  const paths = [
    "/",
    "/courses",
    "/notes",
    "/questions",
    "/sitemap.xml",
    "/dashboard",
    "/onboarding",
    "/settings/subjects",
    "/admin",
    "/admin/courses",
    "/admin/attempts",
    "/admin/audit",
    ...extraPaths,
  ];
  for (const p of paths) {
    revalidatePath(p);
  }
}

/* ============================ REORDER RPC ============================ */

export async function swapOrderAction(
  table:
    | "courses"
    | "papers"
    | "chapters"
    | "lectures"
    | "notes"
    | "chapter_questions"
    | "chapter_formats",
  idA: string,
  idB: string,
  revalidatePaths: string[] = []
): Promise<ActionResult> {
  try {
    const { supabase } = await requireAdmin();
    if (!isUuid(idA) || !isUuid(idB)) return { error: "Invalid item IDs." };

    const { error } = await supabase.rpc("swap_item_order", {
      p_table: table,
      p_id_a: idA,
      p_id_b: idB,
    });

    if (error) return { error: formatDbError(error, "reorder") };
    revalidateAll(revalidatePaths);
    return { ok: true, message: "Order updated." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not reorder." };
  }
}

/* ============================ COURSES ============================ */

export async function createCourseAction(formData: FormData): Promise<ActionResult> {
  try {
    const { supabase } = await requireAdmin();
    const name = String(formData.get("name") ?? "").trim();
    const short_name = String(formData.get("short_name") ?? "").trim();
    const stage_label = String(formData.get("stage_label") ?? "").trim();
    const summary = String(formData.get("summary") ?? "").trim();
    const slug = slugify(String(formData.get("slug") ?? "") || short_name || name);
    const published = formData.get("published") === "on";
    const has_groups = formData.get("has_groups") !== "off";

    if (!name || !short_name || !stage_label || !slug) {
      return { error: "Name, short name, stage label, and valid slug are required." };
    }

    const { data: last } = await supabase
      .from("courses")
      .select("sort_order")
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();

    const { error } = await supabase.from("courses").insert({
      name,
      short_name,
      stage_label,
      summary,
      slug,
      sort_order: (last?.sort_order ?? 0) + 1,
      published,
      has_groups,
    });

    if (error) return { error: formatDbError(error, "course") };
    revalidateAll([`/courses/${slug}`]);
    return { ok: true, message: "Course added." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not add course." };
  }
}

export async function updateCourseAction(formData: FormData): Promise<ActionResult> {
  try {
    const { supabase } = await requireAdmin();
    const id = String(formData.get("id") ?? "");
    if (!isUuid(id)) return { error: "Invalid course ID." };

    const name = String(formData.get("name") ?? "").trim();
    const short_name = String(formData.get("short_name") ?? "").trim();
    const stage_label = String(formData.get("stage_label") ?? "").trim();
    const summary = String(formData.get("summary") ?? "").trim();
    const slug = slugify(String(formData.get("slug") ?? "") || short_name || name);

    if (!name || !short_name || !stage_label || !slug) {
      return { error: "All required course fields must be filled." };
    }

    const { error } = await supabase
      .from("courses")
      .update({ name, short_name, stage_label, summary, slug })
      .eq("id", id);

    if (error) return { error: formatDbError(error, "course") };
    revalidateAll([`/admin/courses/${id}`, `/courses/${slug}`]);
    return { ok: true, message: "Course updated." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not update course." };
  }
}

export async function toggleCoursePublishedAction(
  id: string,
  nextPublished: boolean
): Promise<ActionResult> {
  try {
    const { supabase, user, actorName } = await requireAdmin();
    if (!isUuid(id)) return { error: "Invalid course ID." };

    const { data: before } = await supabase.from("courses").select("name").eq("id", id).maybeSingle();
    const { error } = await supabase
      .from("courses")
      .update({ published: nextPublished })
      .eq("id", id);

    if (error) return { error: formatDbError(error) };
    await recordUserAuditLog({
      userId: user.id,
      userEmail: user.email,
      userName: actorName,
      role: "admin",
      action: nextPublished ? "publish" : "unpublish",
      resourceType: "course",
      resourceId: id,
      resourceTitle: before?.name || id,
      changes: { published: { old: !nextPublished, new: nextPublished } },
    });
    revalidateAll([`/admin/courses/${id}`]);
    return { ok: true, message: nextPublished ? "Course published." : "Course moved to draft." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not update status." };
  }
}

export async function toggleCourseHasGroupsAction(
  id: string,
  nextHasGroups: boolean
): Promise<ActionResult> {
  try {
    const { supabase } = await requireAdmin();
    if (!isUuid(id)) return { error: "Invalid course ID." };

    const { error } = await supabase
      .from("courses")
      .update({ has_groups: nextHasGroups })
      .eq("id", id);

    if (error) return { error: formatDbError(error) };
    revalidateAll([`/admin/courses/${id}`]);
    return {
      ok: true,
      message: nextHasGroups
        ? "Groups enabled (Group 1 / Group 2)."
        : "Groups disabled — course shows subjects only.",
    };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not update group setting." };
  }
}

export async function deleteCourseAction(id: string): Promise<ActionResult> {
  try {
    const { supabase, user, actorName } = await requireAdmin();
    if (!isUuid(id)) return { error: "Invalid course ID." };

    const { data: before } = await supabase.from("courses").select("id, slug, name, short_name, published").eq("id", id).maybeSingle();
    const { error } = await supabase.from("courses").delete().eq("id", id);
    if (error) return { error: formatDbError(error, "course") };
    await recordUserAuditLog({
      userId: user.id,
      userEmail: user.email,
      userName: actorName,
      role: "admin",
      action: "delete",
      resourceType: "course",
      resourceId: id,
      resourceTitle: before?.name || id,
      changes: before ? snapshotForDelete(before as unknown as Record<string, unknown>) : {},
    });
    revalidateAll();
    return { ok: true, message: "Course deleted." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not delete course." };
  }
}

/* ============================ ELECTIVE SLOTS ============================ */

export async function createElectiveSlotAction(formData: FormData): Promise<ActionResult> {
  try {
    const { supabase } = await requireAdmin();
    const course_id = String(formData.get("course_id") ?? "");
    const group_number = Number(formData.get("group_number") ?? 1) as 1 | 2;
    const paper_number = Number(formData.get("paper_number") ?? 4);
    const label = String(formData.get("label") ?? "").trim();

    if (!isUuid(course_id) || !label) {
      return { error: "Course and slot label are required." };
    }
    if (group_number !== 1 && group_number !== 2) {
      return { error: "Group must be 1 or 2." };
    }
    if (!Number.isInteger(paper_number) || paper_number < 1 || paper_number > 20) {
      return { error: "Paper number must be between 1 and 20." };
    }

    const { error } = await supabase.from("elective_slots").insert({
      course_id,
      group_number,
      paper_number,
      label,
      sort_order: paper_number,
    });

    if (error) return { error: formatDbError(error, "elective slot") };
    revalidateAll([`/admin/courses/${course_id}`]);
    return { ok: true, message: "Elective slot added." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not add elective slot." };
  }
}

export async function deleteElectiveSlotAction(
  id: string,
  courseId: string
): Promise<ActionResult> {
  try {
    const { supabase } = await requireAdmin();
    if (!isUuid(id)) return { error: "Invalid slot ID." };

    const { count: optCount } = await supabase
      .from("papers")
      .select("*", { count: "exact", head: true })
      .eq("slot_id", id);

    if ((optCount ?? 0) > 0) {
      return {
        error: `This slot has ${optCount} elective option(s). Remove or unpublish them first.`,
      };
    }

    const { error } = await supabase.from("elective_slots").delete().eq("id", id);
    if (error) return { error: formatDbError(error, "elective slot") };
    revalidateAll([`/admin/courses/${courseId}`]);
    return { ok: true, message: "Elective slot deleted." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not delete elective slot." };
  }
}

/* ============================ PAPERS ============================ */

export async function createPaperAction(formData: FormData): Promise<ActionResult> {
  try {
    const { supabase } = await requireAdmin();
    const course_id = String(formData.get("course_id") ?? "");
    const paper_type = String(formData.get("paper_type") ?? "compulsory") as
      | "compulsory"
      | "elective";
    const title = String(formData.get("title") ?? "").trim();
    const slug = slugify(String(formData.get("slug") ?? "") || title);
    const published = formData.get("published") === "on";

    if (!isUuid(course_id) || !title || !slug) {
      return { error: "Title and valid slug are required." };
    }

    let group_number: 1 | 2 = Number(formData.get("group_number") ?? 1) === 2 ? 2 : 1;
    let paper_number = Number(formData.get("paper_number") ?? 1);
    let slot_id: string | null = null;
    let option_number: number | null = null;

    if (paper_type === "elective") {
      slot_id = String(formData.get("slot_id") ?? "");
      option_number = Number(formData.get("option_number") ?? 1);
      if (!isUuid(slot_id)) return { error: "Select an elective slot." };
      if (!Number.isInteger(option_number) || option_number < 1) {
        return { error: "Option number must be a whole number >= 1." };
      }
      // Look up slot server-side (DB trigger also enforces this!)
      const { data: slot } = await supabase
        .from("elective_slots")
        .select("group_number, paper_number")
        .eq("id", slot_id)
        .eq("course_id", course_id)
        .maybeSingle();
      if (!slot) return { error: "Elective slot not found for this course." };
      group_number = slot.group_number;
      paper_number = slot.paper_number;
    } else if (!Number.isInteger(paper_number) || paper_number < 1 || paper_number > 20) {
      return { error: "Paper number must be between 1 and 20." };
    }

    const { data: last } = await supabase
      .from("papers")
      .select("sort_order")
      .eq("course_id", course_id)
      .eq("group_number", group_number)
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();

    const { error } = await supabase.from("papers").insert({
      course_id,
      group_number,
      paper_number,
      paper_type,
      option_number,
      slot_id,
      slug,
      title,
      sort_order: (last?.sort_order ?? 0) + 1,
      published,
    });

    if (error) return { error: formatDbError(error, "paper") };
    revalidateAll([`/admin/courses/${course_id}`]);
    return { ok: true, message: "Paper added." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not add paper." };
  }
}

export async function updatePaperAction(formData: FormData): Promise<ActionResult> {
  try {
    const { supabase } = await requireAdmin();
    const id = String(formData.get("id") ?? "");
    const course_id = String(formData.get("course_id") ?? "");
    if (!isUuid(id) || !isUuid(course_id)) return { error: "Invalid paper ID." };

    const paper_type = String(formData.get("paper_type") ?? "compulsory") as
      | "compulsory"
      | "elective";
    const title = String(formData.get("title") ?? "").trim();
    const slug = slugify(String(formData.get("slug") ?? "") || title);

    if (!title || !slug) return { error: "Title and valid slug are required." };

    let group_number: 1 | 2 = Number(formData.get("group_number") ?? 1) === 2 ? 2 : 1;
    let paper_number = Number(formData.get("paper_number") ?? 1);
    let slot_id: string | null = null;
    let option_number: number | null = null;

    if (paper_type === "elective") {
      slot_id = String(formData.get("slot_id") ?? "");
      option_number = Number(formData.get("option_number") ?? 1);
      if (!isUuid(slot_id)) return { error: "Select an elective slot." };
      if (!Number.isInteger(option_number) || option_number < 1) {
        return { error: "Option number must be >= 1." };
      }
      const { data: slot } = await supabase
        .from("elective_slots")
        .select("group_number, paper_number")
        .eq("id", slot_id)
        .eq("course_id", course_id)
        .maybeSingle();
      if (!slot) return { error: "Elective slot not found for this course." };
      group_number = slot.group_number;
      paper_number = slot.paper_number;
    } else if (!Number.isInteger(paper_number) || paper_number < 1 || paper_number > 20) {
      return { error: "Paper number must be between 1 and 20." };
    }

    const { error } = await supabase
      .from("papers")
      .update({
        group_number,
        paper_number,
        paper_type,
        option_number,
        slot_id,
        title,
        slug,
      })
      .eq("id", id);

    if (error) return { error: formatDbError(error, "paper") };
    revalidateAll([`/admin/courses/${course_id}`, `/admin/papers/${id}`]);
    return { ok: true, message: "Paper updated." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not update paper." };
  }
}

export async function togglePaperPublishedAction(
  id: string,
  courseId: string,
  nextPublished: boolean
): Promise<ActionResult> {
  try {
    const { supabase, user, actorName } = await requireAdmin();
    if (!isUuid(id)) return { error: "Invalid paper ID." };

    const { data: before } = await supabase.from("papers").select("title").eq("id", id).maybeSingle();
    const { error } = await supabase
      .from("papers")
      .update({ published: nextPublished })
      .eq("id", id);

    if (error) return { error: formatDbError(error) };
    await recordUserAuditLog({
      userId: user.id,
      userEmail: user.email,
      userName: actorName,
      role: "admin",
      action: nextPublished ? "publish" : "unpublish",
      resourceType: "paper",
      resourceId: id,
      resourceTitle: before?.title || id,
      changes: { published: { old: !nextPublished, new: nextPublished } },
    });
    revalidateAll([`/admin/courses/${courseId}`, `/admin/papers/${id}`]);
    return { ok: true, message: nextPublished ? "Paper published." : "Paper unpublished." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not update status." };
  }
}

export async function deletePaperAction(
  id: string,
  courseId: string
): Promise<ActionResult> {
  try {
    const { supabase, user, actorName } = await requireAdmin();
    if (!isUuid(id)) return { error: "Invalid paper ID." };

    const { data: before } = await supabase.from("papers").select("id, course_id, code, title, slug, published").eq("id", id).maybeSingle();
    const { error } = await supabase.from("papers").delete().eq("id", id);
    if (error) return { error: formatDbError(error, "paper") };
    await recordUserAuditLog({
      userId: user.id,
      userEmail: user.email,
      userName: actorName,
      role: "admin",
      action: "delete",
      resourceType: "paper",
      resourceId: id,
      resourceTitle: before?.title || id,
      changes: before ? snapshotForDelete(before as unknown as Record<string, unknown>) : {},
    });
    revalidateAll([`/admin/courses/${courseId}`]);
    return { ok: true, message: "Paper deleted." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not delete paper." };
  }
}

/* ============================ ATTEMPTS ============================ */

export async function createAttemptAction(formData: FormData): Promise<ActionResult> {
  try {
    const { supabase } = await requireAdmin();
    const course_id = String(formData.get("course_id") ?? "");
    const label = String(formData.get("label") ?? "").trim();
    const exam_start_date = String(formData.get("exam_start_date") ?? "").trim();
    const published = formData.get("published") === "on";

    if (!isUuid(course_id) || !label || !/^\d{4}-\d{2}-\d{2}$/.test(exam_start_date)) {
      return { error: "Course, label, and valid exam date (YYYY-MM-DD) are required." };
    }

    const { error } = await supabase
      .from("attempts")
      .insert({ course_id, label, exam_start_date, published });

    if (error) return { error: formatDbError(error, "attempt") };
    revalidateAll([`/admin/courses/${course_id}`]);
    return { ok: true, message: "Exam attempt added." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not add attempt." };
  }
}

export async function updateAttemptAction(formData: FormData): Promise<ActionResult> {
  try {
    const { supabase } = await requireAdmin();
    const id = String(formData.get("id") ?? "");
    const course_id = String(formData.get("course_id") ?? "");
    const label = String(formData.get("label") ?? "").trim();
    const exam_start_date = String(formData.get("exam_start_date") ?? "").trim();

    if (!isUuid(id) || !label || !/^\d{4}-\d{2}-\d{2}$/.test(exam_start_date)) {
      return { error: "Valid label and exam date are required." };
    }

    const { error } = await supabase
      .from("attempts")
      .update({ label, exam_start_date })
      .eq("id", id);

    if (error) return { error: formatDbError(error, "attempt") };
    revalidateAll([`/admin/courses/${course_id}`]);
    return { ok: true, message: "Attempt updated." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not update attempt." };
  }
}

export async function toggleAttemptPublishedAction(
  id: string,
  courseId: string,
  nextPublished: boolean
): Promise<ActionResult> {
  try {
    const { supabase } = await requireAdmin();
    if (!isUuid(id)) return { error: "Invalid attempt ID." };

    const { error } = await supabase
      .from("attempts")
      .update({ published: nextPublished })
      .eq("id", id);

    if (error) return { error: formatDbError(error) };
    revalidateAll([`/admin/courses/${courseId}`]);
    return { ok: true, message: nextPublished ? "Attempt published." : "Attempt unpublished." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not update status." };
  }
}

export async function deleteAttemptAction(
  id: string,
  courseId: string
): Promise<ActionResult> {
  try {
    const { supabase, user, actorName } = await requireAdmin();
    if (!isUuid(id)) return { error: "Invalid attempt ID." };

    const { data: before } = await supabase.from("attempts").select("id, course_id, label, exam_start_date, published").eq("id", id).maybeSingle();
    const { error } = await supabase.from("attempts").delete().eq("id", id);
    if (error) return { error: formatDbError(error, "attempt") };
    await recordUserAuditLog({
      userId: user.id,
      userEmail: user.email,
      userName: actorName,
      role: "admin",
      action: "delete",
      resourceType: "attempt",
      resourceId: id,
      resourceTitle: before?.label || id,
      changes: before ? snapshotForDelete(before as unknown as Record<string, unknown>) : {},
    });
    revalidateAll([`/admin/courses/${courseId}`]);
    return { ok: true, message: "Attempt deleted." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not delete attempt." };
  }
}

/* ============================ CHAPTERS ============================ */

export async function createChapterAction(formData: FormData): Promise<ActionResult> {
  try {
    const { supabase, user, actorName } = await requireAdmin();
    const paper_id = String(formData.get("paper_id") ?? "");
    const title = String(formData.get("title") ?? "").trim();
    const slug = slugify(String(formData.get("slug") ?? "") || title);
    const effort_hours = Number(formData.get("effort_hours") ?? 1);
    const weightage = Number(formData.get("weightage") ?? 0);
    const published = formData.get("published") === "on";

    if (!isUuid(paper_id) || !title || !slug) {
      return { error: "Title and valid slug are required." };
    }
    if (!Number.isFinite(effort_hours) || effort_hours <= 0 || effort_hours > 200) {
      return { error: "Effort hours must be between 0.5 and 200." };
    }
    if (!Number.isInteger(weightage) || weightage < 0 || weightage > 100) {
      return { error: "Weightage must be a whole number from 0 to 100." };
    }

    const { data: last } = await supabase
      .from("chapters")
      .select("sort_order")
      .eq("paper_id", paper_id)
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();

    const { data: created, error } = await supabase
      .from("chapters")
      .insert({
        paper_id,
        title,
        slug,
        effort_hours,
        weightage,
        sort_order: (last?.sort_order ?? 0) + 1,
        published,
      })
      .select("*")
      .single();

    if (error) return { error: formatDbError(error, "chapter") };
    await recordUserAuditLog({
      userId: user.id,
      userEmail: user.email,
      userName: actorName,
      role: "admin",
      action: "create",
      resourceType: "chapter",
      resourceId: created?.id ?? null,
      resourceTitle: title,
      changes: created ? snapshotForCreate(created as unknown as Record<string, unknown>) : {},
    });
    revalidateAll([`/admin/papers/${paper_id}`]);
    return { ok: true, message: "Chapter added." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not add chapter." };
  }
}

export async function bulkCreateChaptersAction(formData: FormData): Promise<ActionResult> {
  try {
    const { supabase } = await requireAdmin();
    const paper_id = String(formData.get("paper_id") ?? "");
    const rawLines = String(formData.get("titles") ?? "");
    const effort_hours = Number(formData.get("effort_hours") ?? 4);
    const weightage = Number(formData.get("weightage") ?? 5);
    const published = formData.get("published") === "on";

    const titles = rawLines
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    if (!isUuid(paper_id) || titles.length === 0) {
      return { error: "Paste at least one chapter title (one per line)." };
    }
    if (!Number.isFinite(effort_hours) || effort_hours <= 0 || effort_hours > 200) {
      return { error: "Default effort hours must be between 0.5 and 200." };
    }
    if (!Number.isInteger(weightage) || weightage < 0 || weightage > 100) {
      return { error: "Default weightage must be between 0 and 100." };
    }

    const { data: existing } = await supabase
      .from("chapters")
      .select("slug, sort_order")
      .eq("paper_id", paper_id)
      .order("sort_order", { ascending: false });

    const usedSlugs = new Set((existing ?? []).map((r) => r.slug));
    let nextOrder = existing?.[0]?.sort_order ?? 0;

    const rows = titles.map((title) => {
      const baseSlug = slugify(title) || `chapter-${nextOrder + 1}`;
      let uniqueSlug = baseSlug;
      let counter = 2;
      while (usedSlugs.has(uniqueSlug)) {
        uniqueSlug = `${baseSlug}-${counter++}`;
      }
      usedSlugs.add(uniqueSlug);
      nextOrder += 1;
      return {
        paper_id,
        title,
        slug: uniqueSlug,
        effort_hours,
        weightage,
        sort_order: nextOrder,
        published,
      };
    });

    const { error } = await supabase.from("chapters").insert(rows);
    if (error) return { error: formatDbError(error, "bulk chapters") };

    revalidateAll([`/admin/papers/${paper_id}`]);
    return {
      ok: true,
      message: `Added ${rows.length} ${rows.length === 1 ? "chapter" : "chapters"}.`,
    };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not bulk add chapters." };
  }
}

export async function updateChapterAction(formData: FormData): Promise<ActionResult> {
  try {
    const { supabase, user, actorName } = await requireAdmin();
    const id = String(formData.get("id") ?? "");
    const paper_id = String(formData.get("paper_id") ?? "");
    if (!isUuid(id)) return { error: "Invalid chapter ID." };

    const title = String(formData.get("title") ?? "").trim();
    const slug = slugify(String(formData.get("slug") ?? "") || title);
    const effort_hours = Number(formData.get("effort_hours") ?? 1);
    const weightage = Number(formData.get("weightage") ?? 0);

    if (!title || !slug) return { error: "Title and valid slug are required." };
    if (!Number.isFinite(effort_hours) || effort_hours <= 0 || effort_hours > 200) {
      return { error: "Effort hours must be between 0.5 and 200." };
    }
    if (!Number.isInteger(weightage) || weightage < 0 || weightage > 100) {
      return { error: "Weightage must be a whole number from 0 to 100." };
    }

    const { data: before } = await supabase
      .from("chapters")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    const { data: updated, error } = await supabase
      .from("chapters")
      .update({ title, slug, effort_hours, weightage })
      .eq("id", id)
      .select("*")
      .single();

    if (error) return { error: formatDbError(error, "chapter") };
    await recordUserAuditLog({
      userId: user.id,
      userEmail: user.email,
      userName: actorName,
      role: "admin",
      action: "update",
      resourceType: "chapter",
      resourceId: id,
      resourceTitle: title,
      changes: computeFieldDiff(
        before as unknown as Record<string, unknown>,
        updated as unknown as Record<string, unknown>
      ),
    });
    revalidateAll([`/admin/papers/${paper_id}`, `/admin/chapters/${id}`]);
    return { ok: true, message: "Chapter updated." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not update chapter." };
  }
}

export async function toggleChapterPublishedAction(
  id: string,
  paperId: string,
  nextPublished: boolean
): Promise<ActionResult> {
  try {
    const { supabase, user, actorName } = await requireAdmin();
    if (!isUuid(id)) return { error: "Invalid chapter ID." };

    const { data: before } = await supabase
      .from("chapters")
      .select("title")
      .eq("id", id)
      .maybeSingle();

    const { error } = await supabase
      .from("chapters")
      .update({ published: nextPublished })
      .eq("id", id);

    if (error) return { error: formatDbError(error) };
    await recordUserAuditLog({
      userId: user.id,
      userEmail: user.email,
      userName: actorName,
      role: "admin",
      action: nextPublished ? "publish" : "unpublish",
      resourceType: "chapter",
      resourceId: id,
      resourceTitle: before?.title || id,
      changes: { published: { old: !nextPublished, new: nextPublished } },
    });
    revalidateAll([`/admin/papers/${paperId}`, `/admin/chapters/${id}`]);
    return { ok: true, message: nextPublished ? "Chapter published." : "Chapter unpublished." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not update status." };
  }
}

export async function deleteChapterAction(
  id: string,
  paperId: string
): Promise<ActionResult> {
  try {
    const { supabase, user, actorName } = await requireAdmin();
    if (!isUuid(id)) return { error: "Invalid chapter ID." };

    const { data: before } = await supabase
      .from("chapters")
      .select("id, paper_id, title, slug, published")
      .eq("id", id)
      .maybeSingle();

    const { error } = await supabase.from("chapters").delete().eq("id", id);
    if (error) return { error: formatDbError(error, "chapter") };
    await recordUserAuditLog({
      userId: user.id,
      userEmail: user.email,
      userName: actorName,
      role: "admin",
      action: "delete",
      resourceType: "chapter",
      resourceId: id,
      resourceTitle: before?.title || id,
      changes: before ? snapshotForDelete(before as unknown as Record<string, unknown>) : {},
    });
    revalidateAll([`/admin/papers/${paperId}`]);
    return { ok: true, message: "Chapter deleted." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not delete chapter." };
  }
}

/* ============================ LECTURES ============================ */

export async function createLectureAction(formData: FormData): Promise<ActionResult> {
  try {
    const { supabase, user, actorName } = await requireAdmin();
    const chapter_id = String(formData.get("chapter_id") ?? "");
    const title = String(formData.get("title") ?? "").trim();
    const rawYouTube = String(formData.get("youtube_id") ?? "").trim();
    const faculty = String(formData.get("faculty") ?? "").trim();
    const rawDuration = String(formData.get("duration_minutes") ?? "").trim();
    const rawStart = String(formData.get("start_time") ?? "").trim();
    const rawEnd = String(formData.get("end_time") ?? "").trim();
    const rawFreshness = String(formData.get("freshness_status") ?? "unknown").trim();
    const attempt_label = normalizeAttemptLabel(String(formData.get("attempt_label") ?? ""));
    const coverage_note = normalizeCoverageNote(String(formData.get("coverage_note") ?? ""));
    const rawUpdateNotes = String(formData.get("update_notes_json") ?? "[]").trim();
    const published = formData.get("published") === "on";

    const freshness_status: FreshnessStatus = isFreshnessStatus(rawFreshness)
      ? rawFreshness
      : "unknown";

    let update_notes: Json = [];
    if (rawUpdateNotes) {
      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(rawUpdateNotes);
      } catch {
        return { error: "Invalid update notes format." };
      }
      const validated = validateUpdateNotesArray(parsedJson);
      if (!validated.ok) {
        return { error: Object.values(validated.errors)[0] ?? "Invalid update note." };
      }
      update_notes = validated.notes as unknown as Json;
    }

    const youtube_id = parseYouTubeId(rawYouTube);
    if (!isUuid(chapter_id) || !title || !youtube_id) {
      return {
        error: "Title and a valid YouTube URL or 11-character video ID are required.",
      };
    }

    let start_seconds = rawStart ? parseTimestampToSeconds(rawStart) : null;
    if (start_seconds === null) {
      start_seconds = parseYouTubeStartSeconds(rawYouTube);
    }
    const end_seconds = rawEnd ? parseTimestampToSeconds(rawEnd) : null;

    if (Number.isNaN(start_seconds) || (start_seconds !== null && start_seconds < 0)) {
      return { error: "Start time must be like 3:44:18, 45:30, 1h20m, or seconds." };
    }
    if (Number.isNaN(end_seconds) || (end_seconds !== null && end_seconds <= 0)) {
      return { error: "End time must be like 5:12:00, 1:10:00, or seconds." };
    }
    if (start_seconds !== null && end_seconds !== null && end_seconds <= start_seconds) {
      return { error: "End time must be after Start time." };
    }

    // Auto-calculate clip duration whenever manual duration is left blank.
    let duration_minutes = rawDuration ? Number(rawDuration) : null;
    if (duration_minutes === null) {
      if (end_seconds !== null) {
        const span = end_seconds - (start_seconds ?? 0);
        if (span > 0) duration_minutes = Math.max(1, Math.ceil(span / 60));
      } else {
        const totalSec = await fetchYouTubeDurationSeconds(youtube_id);
        if (totalSec && totalSec > (start_seconds ?? 0)) {
          duration_minutes = Math.max(1, Math.ceil((totalSec - (start_seconds ?? 0)) / 60));
        }
      }
    } else if (!Number.isInteger(duration_minutes) || duration_minutes <= 0) {
      return { error: "Duration must be a positive number of minutes." };
    }

    const { data: last } = await supabase
      .from("lectures")
      .select("sort_order")
      .eq("chapter_id", chapter_id)
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();

    const basePayload = {
      chapter_id,
      title,
      youtube_id,
      faculty,
      duration_minutes,
      sort_order: (last?.sort_order ?? 0) + 1,
      published,
    };

    const fullPayload = {
      ...basePayload,
      start_seconds,
      end_seconds,
      freshness_status,
      attempt_label,
      coverage_note,
      update_notes,
    };

    let { data: created, error } = await supabase
      .from("lectures")
      .insert(fullPayload)
      .select("*")
      .single();

    // Safe fallback if migration 20270102000100 hasn't been run yet.
    if (
      error &&
      (error.message.includes("freshness_status") ||
        error.message.includes("update_notes") ||
        error.message.includes("coverage_note") ||
        error.message.includes("attempt_label"))
    ) {
      const retry = await supabase
        .from("lectures")
        .insert({ ...basePayload, start_seconds, end_seconds })
        .select("*")
        .single();
      created = retry.data;
      error = retry.error;
    }

    if (error && (error.message.includes("start_seconds") || error.message.includes("end_seconds"))) {
      const retry = await supabase.from("lectures").insert(basePayload).select("*").single();
      created = retry.data;
      error = retry.error;
      if (!error && (start_seconds !== null || end_seconds !== null)) {
        revalidateAll([`/admin/chapters/${chapter_id}`]);
        return {
          ok: true,
          message: "Lecture added (run the latest SQL migration to enable clip timestamps and freshness notes).",
        };
      }
    }

    if (error) return { error: formatDbError(error, "lecture") };

    await recordUserAuditLog({
      userId: user.id,
      userEmail: user.email,
      userName: actorName,
      role: "admin",
      action: "create",
      resourceType: "lecture",
      resourceId: created?.id ?? null,
      resourceTitle: title,
      changes: created
        ? snapshotForCreate(created as unknown as Record<string, unknown>)
        : snapshotForCreate(fullPayload as unknown as Record<string, unknown>),
    });

    revalidateAll([`/admin/chapters/${chapter_id}`]);
    return {
      ok: true,
      message: duration_minutes
        ? `Lecture added (${duration_minutes} min).`
        : "Lecture added.",
    };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not add lecture." };
  }
}

export async function updateLectureAction(formData: FormData): Promise<ActionResult> {
  try {
    const { supabase, user, actorName } = await requireAdmin();
    const id = String(formData.get("id") ?? "");
    const chapter_id = String(formData.get("chapter_id") ?? "");
    const title = String(formData.get("title") ?? "").trim();
    const rawYouTube = String(formData.get("youtube_id") ?? "").trim();
    const youtube_id = parseYouTubeId(rawYouTube);
    const faculty = String(formData.get("faculty") ?? "").trim();
    const rawDuration = String(formData.get("duration_minutes") ?? "").trim();
    const rawStart = String(formData.get("start_time") ?? "").trim();
    const rawEnd = String(formData.get("end_time") ?? "").trim();
    const rawFreshness = String(formData.get("freshness_status") ?? "unknown").trim();
    const attempt_label = normalizeAttemptLabel(String(formData.get("attempt_label") ?? ""));
    const coverage_note = normalizeCoverageNote(String(formData.get("coverage_note") ?? ""));
    const rawUpdateNotes = String(formData.get("update_notes_json") ?? "[]").trim();

    if (!isUuid(id) || !title || !youtube_id) {
      return { error: "Title and a valid YouTube URL or 11-char ID are required." };
    }

    const freshness_status: FreshnessStatus = isFreshnessStatus(rawFreshness)
      ? rawFreshness
      : "unknown";

    let update_notes: Json = [];
    if (rawUpdateNotes) {
      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(rawUpdateNotes);
      } catch {
        return { error: "Invalid update notes format." };
      }
      const validated = validateUpdateNotesArray(parsedJson);
      if (!validated.ok) {
        return { error: Object.values(validated.errors)[0] ?? "Invalid update note." };
      }
      update_notes = validated.notes as unknown as Json;
    }

    let start_seconds = rawStart ? parseTimestampToSeconds(rawStart) : null;
    if (start_seconds === null) {
      start_seconds = parseYouTubeStartSeconds(rawYouTube);
    }
    const end_seconds = rawEnd ? parseTimestampToSeconds(rawEnd) : null;

    if (Number.isNaN(start_seconds) || (start_seconds !== null && start_seconds < 0)) {
      return { error: "Start time must be like 3:44:18, 45:30, 1h20m, or seconds." };
    }
    if (Number.isNaN(end_seconds) || (end_seconds !== null && end_seconds <= 0)) {
      return { error: "End time must be like 5:12:00, 1:10:00, or seconds." };
    }
    if (start_seconds !== null && end_seconds !== null && end_seconds <= start_seconds) {
      return { error: "End time must be after Start time." };
    }

    let duration_minutes = rawDuration ? Number(rawDuration) : null;
    if (duration_minutes === null) {
      if (end_seconds !== null) {
        const span = end_seconds - (start_seconds ?? 0);
        if (span > 0) duration_minutes = Math.max(1, Math.ceil(span / 60));
      } else {
        const totalSec = await fetchYouTubeDurationSeconds(youtube_id);
        if (totalSec && totalSec > (start_seconds ?? 0)) {
          duration_minutes = Math.max(1, Math.ceil((totalSec - (start_seconds ?? 0)) / 60));
        }
      }
    } else if (!Number.isInteger(duration_minutes) || duration_minutes <= 0) {
      return { error: "Duration must be a positive number of minutes." };
    }

    const { data: before } = await supabase
      .from("lectures")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    const basePayload = { title, youtube_id, faculty, duration_minutes };
    const fullPayload = {
      ...basePayload,
      start_seconds,
      end_seconds,
      freshness_status,
      attempt_label,
      coverage_note,
      update_notes,
    };

    let { data: updated, error } = await supabase
      .from("lectures")
      .update(fullPayload)
      .eq("id", id)
      .select("*")
      .single();

    if (
      error &&
      (error.message.includes("freshness_status") ||
        error.message.includes("update_notes") ||
        error.message.includes("coverage_note") ||
        error.message.includes("attempt_label"))
    ) {
      const retry = await supabase
        .from("lectures")
        .update({ ...basePayload, start_seconds, end_seconds })
        .eq("id", id)
        .select("*")
        .single();
      updated = retry.data;
      error = retry.error;
    }

    if (error && (error.message.includes("start_seconds") || error.message.includes("end_seconds"))) {
      const retry = await supabase.from("lectures").update(basePayload).eq("id", id).select("*").single();
      updated = retry.data;
      error = retry.error;
    }

    if (error) return { error: formatDbError(error, "lecture") };

    await recordUserAuditLog({
      userId: user.id,
      userEmail: user.email,
      userName: actorName,
      role: "admin",
      action: "update",
      resourceType: "lecture",
      resourceId: id,
      resourceTitle: title,
      changes: computeFieldDiff(
        before as unknown as Record<string, unknown>,
        (updated ?? fullPayload) as unknown as Record<string, unknown>
      ),
    });

    revalidateAll([`/admin/chapters/${chapter_id}`]);
    return {
      ok: true,
      message: duration_minutes
        ? `Lecture updated (${duration_minutes} min).`
        : "Lecture updated.",
    };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not update lecture." };
  }
}

export async function toggleLecturePublishedAction(
  id: string,
  chapterId: string,
  nextPublished: boolean
): Promise<ActionResult> {
  try {
    const { supabase, user, actorName } = await requireAdmin();
    if (!isUuid(id)) return { error: "Invalid lecture ID." };

    const { data: before } = await supabase
      .from("lectures")
      .select("title")
      .eq("id", id)
      .maybeSingle();

    const { error } = await supabase
      .from("lectures")
      .update({ published: nextPublished })
      .eq("id", id);

    if (error) return { error: formatDbError(error) };
    await recordUserAuditLog({
      userId: user.id,
      userEmail: user.email,
      userName: actorName,
      role: "admin",
      action: nextPublished ? "publish" : "unpublish",
      resourceType: "lecture",
      resourceId: id,
      resourceTitle: before?.title || id,
      changes: { published: { old: !nextPublished, new: nextPublished } },
    });
    revalidateAll([`/admin/chapters/${chapterId}`]);
    return { ok: true, message: nextPublished ? "Lecture published." : "Lecture unpublished." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not update status." };
  }
}

export async function deleteLectureAction(
  id: string,
  chapterId: string
): Promise<ActionResult> {
  try {
    const { supabase, user, actorName } = await requireAdmin();
    if (!isUuid(id)) return { error: "Invalid lecture ID." };

    const { data: before } = await supabase
      .from("lectures")
      .select("id, chapter_id, title, youtube_id, faculty, freshness_status, attempt_label, published")
      .eq("id", id)
      .maybeSingle();

    const { error } = await supabase.from("lectures").delete().eq("id", id);
    if (error) return { error: formatDbError(error, "lecture") };
    await recordUserAuditLog({
      userId: user.id,
      userEmail: user.email,
      userName: actorName,
      role: "admin",
      action: "delete",
      resourceType: "lecture",
      resourceId: id,
      resourceTitle: before?.title || id,
      changes: before ? snapshotForDelete(before as unknown as Record<string, unknown>) : {},
    });
    revalidateAll([`/admin/chapters/${chapterId}`]);
    return { ok: true, message: "Lecture deleted." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not delete lecture." };
  }
}

/* ============================ NOTES ============================ */

export async function createNoteAction(formData: FormData): Promise<ActionResult> {
  try {
    const { supabase, user, actorName } = await requireAdmin();
    const chapter_id = String(formData.get("chapter_id") ?? "");
    const title = String(formData.get("title") ?? "").trim();
    const source_url = String(formData.get("source_url") ?? "").trim();
    const author = String(formData.get("author") ?? "").trim();
    const published = formData.get("published") === "on";

    if (!isUuid(chapter_id) || !title || !isValidHttpUrl(source_url)) {
      return { error: "Title and a valid http(s) note URL are required." };
    }

    const { data: last } = await supabase
      .from("notes")
      .select("sort_order")
      .eq("chapter_id", chapter_id)
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();

    const { data: created, error } = await supabase
      .from("notes")
      .insert({
        chapter_id,
        title,
        source_url,
        author,
        sort_order: (last?.sort_order ?? 0) + 1,
        published,
      })
      .select("*")
      .single();

    if (error) return { error: formatDbError(error, "note") };
    await recordUserAuditLog({
      userId: user.id,
      userEmail: user.email,
      userName: actorName,
      role: "admin",
      action: "create",
      resourceType: "note",
      resourceId: created?.id ?? null,
      resourceTitle: title,
      changes: created ? snapshotForCreate(created as unknown as Record<string, unknown>) : {},
    });
    revalidateAll([`/admin/chapters/${chapter_id}`]);
    return { ok: true, message: "Note link added." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not add note link." };
  }
}

export async function updateNoteAction(formData: FormData): Promise<ActionResult> {
  try {
    const { supabase, user, actorName } = await requireAdmin();
    const id = String(formData.get("id") ?? "");
    const chapter_id = String(formData.get("chapter_id") ?? "");
    const title = String(formData.get("title") ?? "").trim();
    const source_url = String(formData.get("source_url") ?? "").trim();
    const author = String(formData.get("author") ?? "").trim();

    if (!isUuid(id) || !title || !isValidHttpUrl(source_url)) {
      return { error: "Title and a valid http(s) note URL are required." };
    }

    const { data: before } = await supabase.from("notes").select("*").eq("id", id).maybeSingle();
    const { data: updated, error } = await supabase
      .from("notes")
      .update({ title, source_url, author })
      .eq("id", id)
      .select("*")
      .single();

    if (error) return { error: formatDbError(error, "note") };
    await recordUserAuditLog({
      userId: user.id,
      userEmail: user.email,
      userName: actorName,
      role: "admin",
      action: "update",
      resourceType: "note",
      resourceId: id,
      resourceTitle: title,
      changes: computeFieldDiff(
        before as unknown as Record<string, unknown>,
        updated as unknown as Record<string, unknown>
      ),
    });
    revalidateAll([`/admin/chapters/${chapter_id}`]);
    return { ok: true, message: "Note link updated." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not update note link." };
  }
}

export async function toggleNotePublishedAction(
  id: string,
  chapterId: string,
  nextPublished: boolean
): Promise<ActionResult> {
  try {
    const { supabase, user, actorName } = await requireAdmin();
    if (!isUuid(id)) return { error: "Invalid note ID." };

    const { data: before } = await supabase.from("notes").select("title").eq("id", id).maybeSingle();
    const { error } = await supabase
      .from("notes")
      .update({ published: nextPublished })
      .eq("id", id);

    if (error) return { error: formatDbError(error) };
    await recordUserAuditLog({
      userId: user.id,
      userEmail: user.email,
      userName: actorName,
      role: "admin",
      action: nextPublished ? "publish" : "unpublish",
      resourceType: "note",
      resourceId: id,
      resourceTitle: before?.title || id,
      changes: { published: { old: !nextPublished, new: nextPublished } },
    });
    revalidateAll([`/admin/chapters/${chapterId}`]);
    return { ok: true, message: nextPublished ? "Note published." : "Note unpublished." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not update status." };
  }
}

export async function deleteNoteAction(
  id: string,
  chapterId: string
): Promise<ActionResult> {
  try {
    const { supabase, user, actorName } = await requireAdmin();
    if (!isUuid(id)) return { error: "Invalid note ID." };

    const { data: before } = await supabase
      .from("notes")
      .select("id, chapter_id, title, source_url, author, published")
      .eq("id", id)
      .maybeSingle();

    const { error } = await supabase.from("notes").delete().eq("id", id);
    if (error) return { error: formatDbError(error, "note") };
    await recordUserAuditLog({
      userId: user.id,
      userEmail: user.email,
      userName: actorName,
      role: "admin",
      action: "delete",
      resourceType: "note",
      resourceId: id,
      resourceTitle: before?.title || id,
      changes: before ? snapshotForDelete(before as unknown as Record<string, unknown>) : {},
    });
    revalidateAll([`/admin/chapters/${chapterId}`]);
    return { ok: true, message: "Note deleted." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not delete note." };
  }
}
