import type { MetadataRoute } from "next";
import { siteConfig } from "@/lib/siteConfig";
import { createPublicClient } from "@/lib/supabase/publicClient";
import { hasSupabaseEnv } from "@/lib/supabase/config";

export const revalidate = 3600;

/**
 * Intentionally excludes /login, /dashboard, /onboarding, /settings, /contribute,
 * /admin (private / noindex), AND empty chapters/papers with no published rich content.
 * Empty pages are automatically added back as soon as content is published.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticRoutes: MetadataRoute.Sitemap = [
    "",
    "/courses",
    "/notes",
    "/questions",
    "/updates",
    "/contributors",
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
    const supabase = createPublicClient();
    const [coursesRes, papersRes, chaptersRes, notesRes, questionsRes, formatsRes, lecturesRes, updatesRes] =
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
        supabase
          .from("lectures")
          .select("chapter_id, updated_at")
          .eq("published", true)
          .eq("hidden_by_report", false),
        supabase
          .from("updates")
          .select("slug, updated_at")
          .eq("status", "published"),
      ]);

    const courses = coursesRes.data ?? [];
    const papers = papersRes.data ?? [];
    const chapters = chaptersRes.data ?? [];
    const courseById = new Map(courses.map((c) => [c.id, c]));
    const paperById = new Map(papers.map((p) => [p.id, p]));
    const chapterById = new Map(chapters.map((ch) => [ch.id, ch]));

    // Build sets of chapters & papers that actually have published rich content.
    const chaptersWithContent = new Set<string>();
    for (const sn of notesRes.error ? [] : (notesRes.data ?? [])) chaptersWithContent.add(sn.chapter_id);
    for (const q of questionsRes.error ? [] : (questionsRes.data ?? [])) chaptersWithContent.add(q.chapter_id);
    for (const f of formatsRes.error ? [] : (formatsRes.data ?? [])) chaptersWithContent.add(f.chapter_id);
    for (const l of lecturesRes.error ? [] : (lecturesRes.data ?? [])) chaptersWithContent.add(l.chapter_id);

    const papersWithContent = new Set<string>();
    for (const ch of chapters) {
      if (chaptersWithContent.has(ch.id)) papersWithContent.add(ch.paper_id);
    }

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
      if (!papersWithContent.has(p.id)) continue;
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
      if (!chaptersWithContent.has(ch.id)) continue;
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

    if (!updatesRes.error) {
      for (const u of updatesRes.data ?? []) {
        entries.push({
          url: `${siteConfig.url}/updates/${u.slug}`,
          lastModified: new Date(u.updated_at),
          changeFrequency: "weekly",
          priority: 0.85,
        });
      }
    }

    return entries;
  } catch {
    return staticRoutes;
  }
}
