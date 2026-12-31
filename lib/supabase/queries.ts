import { cache } from "react";
import { cookies } from "next/headers";
import { createClient } from "./server";
import { hasSupabaseEnv } from "./config";
import {
  getCachedCourseWithPapers,
  getCachedPublishedCourses,
} from "./publicCache";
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

async function hasAuthCookie(): Promise<boolean> {
  try {
    const store = await cookies();
    return store
      .getAll()
      .some((c) => /^sb-.+-auth-token/.test(c.name) && Boolean(c.value));
  } catch {
    return false;
  }
}

/**
 * Request-deduped authenticated user + profile lookup.
 * Skips Auth server completely when no Supabase auth cookie is present.
 * Never trusts getSession() alone for authorization.
 */
export const getAuthContext = cache(async (): Promise<AuthContext | null> => {
  if (!hasSupabaseEnv()) return null;
  if (!(await hasAuthCookie())) return null;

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
});

/**
 * Public catalogue reads — served via cookie-free unstable_cache (tag: "public-content").
 * Invalidated instantly on every admin mutation.
 */
export const getPublishedCourses = cache(
  async (): Promise<{ courses: CourseRow[]; tableReady: boolean }> => {
    return getCachedPublishedCourses();
  }
);

export const getPublishedCourseWithPapers = cache(
  async (
    slug: string
  ): Promise<{
    course: CourseRow | null;
    papers: PaperRow[];
    chapterCounts: Record<string, number>;
    tableReady: boolean;
  }> => {
    return getCachedCourseWithPapers(slug);
  }
);
