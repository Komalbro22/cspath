import type { MetadataRoute } from "next";
import { siteConfig } from "@/lib/siteConfig";

/**
 * Intentionally excludes /login, /dashboard, /onboarding, and /admin (private / noindex).
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const routes = [
    "",
    "/courses",
    "/courses/cseet",
    "/courses/executive",
    "/courses/professional",
    "/about",
    "/privacy",
    "/terms",
    "/copyright",
  ];

  return routes.map((route) => ({
    url: `${siteConfig.url}${route}`,
    lastModified: new Date("2026-12-30"),
    changeFrequency: route === "" ? "weekly" : "monthly",
    priority: route === "" ? 1 : route.startsWith("/courses") ? 0.8 : 0.5,
  }));
}
