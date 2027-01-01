import { Breadcrumbs } from "@/components/admin/AdminPrimitives";
import {
  UpdatesAdminClient,
  type AdminUpdateItem,
} from "@/components/admin/UpdatesAdminClient";
import {
  normalizeFaqItems,
  normalizeInternalLinks,
  normalizeKeyDates,
} from "@/lib/updates";
import { createClient } from "@/lib/supabase/server";

export default async function AdminUpdatesPage() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("updates")
    .select("*")
    .order("updated_at", { ascending: false });

  const tableReady = !error;
  const updates: AdminUpdateItem[] = error
    ? []
    : (data ?? []).map((row) => ({
        id: row.id,
        slug: row.slug,
        title: row.title,
        summary: row.summary,
        quick_answer: row.quick_answer,
        body_html: row.body_html,
        category: row.category,
        course_tag: row.course_tag,
        source_name: row.source_name,
        source_url: row.source_url,
        published_at: row.published_at,
        author_name: row.author_name,
        seo_title: row.seo_title,
        seo_description: row.seo_description,
        faq: normalizeFaqItems(row.faq),
        key_dates: normalizeKeyDates(row.key_dates),
        internal_links: normalizeInternalLinks(row.internal_links),
        status: row.status,
        featured_image_url: row.featured_image_url,
        updated_at: row.updated_at,
      }));

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Breadcrumbs
          items={[
            { label: "Overview", href: "/admin" },
            { label: "Updates" },
          ]}
        />
        <h1 className="text-3xl font-bold text-ink">ICSI Updates &amp; Blog</h1>
        <p className="text-sm text-ink-muted">
          Publish verified ICSI announcements with Quick Answer boxes, key dates
          tables, FAQ schema, and mandatory official source links. See{" "}
          <code>UPDATES_GUIDE.md</code> for editorial rules.
        </p>
      </div>

      <UpdatesAdminClient updates={updates} tableReady={tableReady} />
    </div>
  );
}
