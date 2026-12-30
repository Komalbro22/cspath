import { createClient } from "./server";
import { hasSupabaseEnv } from "./config";
import type {
  CourseRow,
  PaperRow,
  ProfileRow,
} from "./types";
import type { User } from "@supabase/supabase-js";

export interface AuthContext {
  user: User;
  profile: ProfileRow;
}

/**
 * Fetches the authenticated user via Auth server verification (getUser) and their own profile.
 * Never trusts getSession() alone for authorization.
 */
export async function getAuthContext(): Promise<AuthContext | null> {
  if (!hasSupabaseEnv()) return null;
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) return null;

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError || !profile) return null;

  return { user, profile };
}

/**
 * Public catalogue reads — protected by RLS so only published content is ever returned
 * for anon and student callers.
 */
export async function getPublishedCourses(): Promise<{
  courses: CourseRow[];
  tableReady: boolean;
}> {
  if (!hasSupabaseEnv()) return { courses: [], tableReady: false };

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("courses")
      .select("*")
      .eq("published", true)
      .order("sort_order", { ascending: true });

    if (error) {
      return { courses: [], tableReady: false };
    }

    return { courses: data ?? [], tableReady: true };
  } catch {
    return { courses: [], tableReady: false };
  }
}

export async function getPublishedCourseWithPapers(slug: string): Promise<{
  course: CourseRow | null;
  papers: PaperRow[];
  chapterCounts: Record<string, number>;
  tableReady: boolean;
}> {
  if (!hasSupabaseEnv()) {
    return { course: null, papers: [], chapterCounts: {}, tableReady: false };
  }

  try {
    const supabase = await createClient();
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
}
