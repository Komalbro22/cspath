import type { MetadataRoute } from "next";
import { siteConfig } from "@/lib/siteConfig";
import { hasSupabaseEnv } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Intentionally excludes /login, /dashboard, /onboarding, /settings, /contribute,
 * and /admin (private / noindex).
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticRoutes: MetadataRoute.Sitemap = [
    "",
    "/courses",
    "/notes",
    "/questions",
    "/about",
    "/privacy",
    "/terms",
    "/copyright",
  ].map((route) => ({
    url: `${siteConfig.url}${route}`,
    lastModified: new Date("2026-12-31"),
    changeFrequency: route === "" ? "weekly" : "monthly",
    priority:
      route === "" ? 1 : route === "/courses" || route === "/notes" || route === "/questions" ? 0.9 : 0.5,
  }));

  if (!hasSupabaseEnv()) return staticRoutes;

  try {
    const supabase = await createClient();
    const [coursesRes, papersRes, chaptersRes, notesRes, questionsRes, formatsRes] =
      await Promise.all([
        supabase
          .from("courses")
          .select("id, slug, updated_at")
          .eq("published", true),
        supabase
          .from("papers")
          .select("id, course_id, slug, updated_at")
          .eq("published", true),
        supabase
          .from("chapters")
          .select("id, paper_id, slug, updated_at")
          .eq("published", true),
        supabase
          .from("study_notes")
          .select("chapter_id, updated_at")
          .eq("published", true),
        supabase
          .from("chapter_questions")
          .select("chapter_id, updated_at")
          .eq("published", true),
        supabase
          .from("chapter_formats")
          .select("chapter_id, updated_at")
          .eq("published", true),
      ]);

    const courses = coursesRes.data ?? [];
    const papers = papersRes.data ?? [];
    const chapters = chaptersRes.data ?? [];
    const courseById = new Map(courses.map((c) => [c.id, c]));
    const paperById = new Map(papers.map((p) => [p.id, p]));
    const chapterById = new Map(chapters.map((ch) => [ch.id, ch]));

    const entries: MetadataRoute.Sitemap = [...staticRoutes];

    for (const c of courses) {
      entries.push({
        url: `${siteConfig.url}/courses/${c.slug}`,
        lastModified: new Date(c.updated_at),
        changeFrequency: "weekly",
        priority: 0.85,
      });
    }

    for (const p of papers) {
      const c = courseById.get(p.course_id);
      if (!c) continue;
      entries.push({
        url: `${siteConfig.url}/courses/${c.slug}/${p.slug}`,
        lastModified: new Date(p.updated_at),
        changeFrequency: "weekly",
        priority: 0.8,
      });
    }

    for (const ch of chapters) {
      const p = paperById.get(ch.paper_id);
      const c = p ? courseById.get(p.course_id) : undefined;
      if (!p || !c) continue;
      entries.push({
        url: `${siteConfig.url}/courses/${c.slug}/${p.slug}/${ch.slug}`,
        lastModified: new Date(ch.updated_at),
        changeFrequency: "weekly",
        priority: 0.75,
      });
    }

    if (!notesRes.error) {
      for (const sn of notesRes.data ?? []) {
        const ch = chapterById.get(sn.chapter_id);
        const p = ch ? paperById.get(ch.paper_id) : undefined;
        const c = p ? courseById.get(p.course_id) : undefined;
        if (!ch || !p || !c) continue;
        entries.push({
          url: `${siteConfig.url}/courses/${c.slug}/${p.slug}/${ch.slug}/notes`,
          lastModified: new Date(sn.updated_at),
          changeFrequency: "weekly",
          priority: 0.8,
        });
      }
    }

    if (!questionsRes.error) {
      const latestByChapter = new Map<string, string>();
      for (const q of questionsRes.data ?? []) {
        const prev = latestByChapter.get(q.chapter_id);
        if (!prev || q.updated_at > prev) latestByChapter.set(q.chapter_id, q.updated_at);
      }
      for (const [chapterId, updatedAt] of latestByChapter.entries()) {
        const ch = chapterById.get(chapterId);
        const p = ch ? paperById.get(ch.paper_id) : undefined;
        const c = p ? courseById.get(p.course_id) : undefined;
        if (!ch || !p || !c) continue;
        entries.push({
          url: `${siteConfig.url}/courses/${c.slug}/${p.slug}/${ch.slug}/questions`,
          lastModified: new Date(updatedAt),
          changeFrequency: "weekly",
          priority: 0.75,
        });
      }
    }

    if (!formatsRes.error) {
      const latestByChapter = new Map<string, string>();
      for (const f of formatsRes.data ?? []) {
        const prev = latestByChapter.get(f.chapter_id);
        if (!prev || f.updated_at > prev) latestByChapter.set(f.chapter_id, f.updated_at);
      }
      for (const [chapterId, updatedAt] of latestByChapter.entries()) {
        const ch = chapterById.get(chapterId);
        const p = ch ? paperById.get(ch.paper_id) : undefined;
        const c = p ? courseById.get(p.course_id) : undefined;
        if (!ch || !p || !c) continue;
        entries.push({
          url: `${siteConfig.url}/courses/${c.slug}/${p.slug}/${ch.slug}/formats`,
          lastModified: new Date(updatedAt),
          changeFrequency: "weekly",
          priority: 0.75,
        });
      }
    }

    return entries;
  } catch {
    return staticRoutes;
  }
}
