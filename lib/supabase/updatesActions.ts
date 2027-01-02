"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { createClient } from "./server";
import { recordUserAuditLog } from "./audit";
import { computeFieldDiff, snapshotForCreate, snapshotForDelete } from "@/lib/audit";
import { PUBLIC_CACHE_TAG } from "./publicCache";
import { sanitizeStudyHtml } from "@/lib/sanitizeStudyNote";
import {
  isUpdateCategory,
  isUpdateCourseTag,
  normalizeFaqItems,
  normalizeInternalLinks,
  normalizeKeyDates,
} from "@/lib/updates";
import { isValidHttpUrl, isUuid, slugify } from "@/lib/validation";
import type { Json } from "./types";

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Authentication required.");

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role, is_blocked, full_name")
    .eq("id", user.id)
    .maybeSingle();

  if (error || !profile || profile.role !== "admin" || profile.is_blocked) {
    throw new Error("Admin access required.");
  }

  return { supabase, user, actorName: profile.full_name || user.email || "Admin" };
}

function revalidateUpdatePaths(slug?: string) {
  revalidateTag(PUBLIC_CACHE_TAG, { expire: 0 });
  revalidatePath("/");
  revalidatePath("/updates");
  revalidatePath("/updates/rss.xml");
  revalidatePath("/sitemap.xml");
  revalidatePath("/admin/updates");
  revalidatePath("/admin/audit");
  if (slug) revalidatePath(`/updates/${slug}`);
}

export async function previewUpdateHtmlAction(
  rawHtml: string
): Promise<{ html?: string; error?: string }> {
  try {
    await requireAdmin();
    return { html: sanitizeStudyHtml(rawHtml ?? "") };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Preview failed." };
  }
}

export async function saveUpdateAction(input: {
  id?: string;
  slug: string;
  title: string;
  summary: string;
  quickAnswer: string;
  bodyHtml: string;
  category: string;
  courseTag: string;
  sourceName: string;
  sourceUrl: string;
  authorName: string;
  seoTitle: string;
  seoDescription: string;
  faq: unknown;
  keyDates: unknown;
  internalLinks: unknown;
  status: "draft" | "published";
  featuredImageUrl?: string | null;
}): Promise<{ ok?: boolean; error?: string; message?: string; slug?: string }> {
  try {
    const { supabase, user, actorName } = await requireAdmin();

    const title = input.title.trim();
    if (title.length < 5 || title.length > 180) {
      return { error: "Title must be between 5 and 180 characters." };
    }

    const cleanSlug = slugify(input.slug || title);
    if (!cleanSlug) {
      return { error: "Please enter a valid URL slug." };
    }

    if (!isUpdateCategory(input.category)) {
      return { error: "Please select a valid category." };
    }

    if (!isUpdateCourseTag(input.courseTag)) {
      return { error: "Please select a valid course tag." };
    }

    const sourceUrl = input.sourceUrl.trim();
    if (!isValidHttpUrl(sourceUrl)) {
      return { error: "Official source URL (https://...) is required." };
    }

    const sourceName = input.sourceName.trim() || "ICSI";
    if (sourceName.length < 2 || sourceName.length > 120) {
      return { error: "Source name must be between 2 and 120 characters." };
    }

    const sanitizedBody = sanitizeStudyHtml(input.bodyHtml ?? "");
    if (!sanitizedBody) {
      return { error: "Article body HTML cannot be empty after sanitization." };
    }

    const imgUrl = (input.featuredImageUrl ?? "").trim();
    if (imgUrl && !isValidHttpUrl(imgUrl)) {
      return { error: "Featured image URL must be a valid http(s) URL." };
    }

    const status: "draft" | "published" =
      input.status === "published" ? "published" : "draft";
    const faq = normalizeFaqItems(input.faq);
    const keyDates = normalizeKeyDates(input.keyDates);
    const internalLinks = normalizeInternalLinks(input.internalLinks);

    if (input.id) {
      if (!isUuid(input.id)) return { error: "Invalid update ID." };

      const { data: existing } = await supabase
        .from("updates")
        .select("*")
        .eq("id", input.id)
        .maybeSingle();

      if (!existing) return { error: "Update not found." };

      // Preserve permanent 308 redirect if a published update's slug changes.
      if (existing.status === "published" && existing.slug !== cleanSlug) {
        await supabase.from("update_slug_redirects").upsert(
          { old_slug: existing.slug, update_id: input.id },
          { onConflict: "old_slug" }
        );
      }

      const publishedAt =
        status === "published"
          ? existing.published_at ?? new Date().toISOString()
          : existing.published_at;

      const patchPayload = {
        slug: cleanSlug,
        title,
        summary: input.summary.trim().slice(0, 360),
        quick_answer: input.quickAnswer.trim().slice(0, 600),
        body_html: sanitizedBody,
        category: input.category,
        course_tag: input.courseTag,
        source_name: sourceName,
        source_url: sourceUrl,
        published_at: publishedAt,
        author_name: input.authorName.trim().slice(0, 120) || "CS Path Editorial",
        seo_title: input.seoTitle.trim().slice(0, 75),
        seo_description: input.seoDescription.trim().slice(0, 180),
        faq: faq as unknown as Json,
        key_dates: keyDates as unknown as Json,
        internal_links: internalLinks as unknown as Json,
        status,
        featured_image_url: imgUrl || null,
      };

      const { data: updated, error } = await supabase
        .from("updates")
        .update(patchPayload)
        .eq("id", input.id)
        .select("*")
        .single();

      if (error) return { error: error.message };

      await recordUserAuditLog({
        userId: user.id,
        userEmail: user.email,
        userName: actorName,
        role: "admin",
        action:
          existing.status !== status
            ? status === "published"
              ? "publish"
              : "unpublish"
            : "update",
        resourceType: "update",
        resourceId: input.id,
        resourceTitle: title,
        changes: computeFieldDiff(
          existing as unknown as Record<string, unknown>,
          (updated ?? patchPayload) as unknown as Record<string, unknown>
        ),
      });

      revalidateUpdatePaths(cleanSlug);
      if (existing.slug !== cleanSlug) revalidateUpdatePaths(existing.slug);
      return {
        ok: true,
        slug: cleanSlug,
        message:
          existing.status === "published" && existing.slug !== cleanSlug
            ? `Saved! Old URL now 308-redirects to /updates/${cleanSlug}.`
            : "Update saved.",
      };
    }

    const insertPayload = {
      slug: cleanSlug,
      title,
      summary: input.summary.trim().slice(0, 360),
      quick_answer: input.quickAnswer.trim().slice(0, 600),
      body_html: sanitizedBody,
      category: input.category,
      course_tag: input.courseTag,
      source_name: sourceName,
      source_url: sourceUrl,
      published_at: status === "published" ? new Date().toISOString() : null,
      author_name: input.authorName.trim().slice(0, 120) || "CS Path Editorial",
      seo_title: input.seoTitle.trim().slice(0, 75),
      seo_description: input.seoDescription.trim().slice(0, 180),
      faq: faq as unknown as Json,
      key_dates: keyDates as unknown as Json,
      internal_links: internalLinks as unknown as Json,
      status,
      featured_image_url: imgUrl || null,
      created_by: user.id,
    };

    const { data: created, error } = await supabase
      .from("updates")
      .insert(insertPayload)
      .select("*")
      .single();

    if (error) return { error: error.message };

    await recordUserAuditLog({
      userId: user.id,
      userEmail: user.email,
      userName: actorName,
      role: "admin",
      action: "create",
      resourceType: "update",
      resourceId: created?.id ?? null,
      resourceTitle: title,
      changes: snapshotForCreate((created ?? insertPayload) as unknown as Record<string, unknown>),
    });

    revalidateUpdatePaths(cleanSlug);
    return {
      ok: true,
      slug: cleanSlug,
      message: status === "published" ? "Update published!" : "Draft saved.",
    };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not save update." };
  }
}

export async function toggleUpdateStatusAction(
  id: string,
  slug: string,
  nextStatus: "draft" | "published"
): Promise<{ ok?: boolean; error?: string; message?: string }> {
  try {
    const { supabase, user, actorName } = await requireAdmin();
    if (!isUuid(id)) return { error: "Invalid update ID." };

    const { data: existing } = await supabase
      .from("updates")
      .select("title, status, published_at")
      .eq("id", id)
      .maybeSingle();

    const { error } = await supabase
      .from("updates")
      .update({
        status: nextStatus,
        published_at:
          nextStatus === "published"
            ? existing?.published_at ?? new Date().toISOString()
            : existing?.published_at ?? null,
      })
      .eq("id", id);

    if (error) return { error: error.message };

    await recordUserAuditLog({
      userId: user.id,
      userEmail: user.email,
      userName: actorName,
      role: "admin",
      action: nextStatus === "published" ? "publish" : "unpublish",
      resourceType: "update",
      resourceId: id,
      resourceTitle: existing?.title || slug,
      changes: { status: { old: existing?.status ?? null, new: nextStatus } },
    });

    revalidateUpdatePaths(slug);
    return {
      ok: true,
      message: nextStatus === "published" ? "Published." : "Moved to draft.",
    };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not change status." };
  }
}

export async function deleteUpdateAction(
  id: string,
  slug: string
): Promise<{ ok?: boolean; error?: string; message?: string }> {
  try {
    const { supabase, user, actorName } = await requireAdmin();
    if (!isUuid(id)) return { error: "Invalid update ID." };

    const { data: existing } = await supabase
      .from("updates")
      .select("id, slug, title, category, course_tag, status")
      .eq("id", id)
      .maybeSingle();

    const { error } = await supabase.from("updates").delete().eq("id", id);
    if (error) return { error: error.message };

    await recordUserAuditLog({
      userId: user.id,
      userEmail: user.email,
      userName: actorName,
      role: "admin",
      action: "delete",
      resourceType: "update",
      resourceId: id,
      resourceTitle: existing?.title || slug,
      changes: existing
        ? snapshotForDelete(existing as unknown as Record<string, unknown>)
        : { slug },
    });

    revalidateUpdatePaths(slug);
    return { ok: true, message: "Update deleted." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not delete update." };
  }
}
