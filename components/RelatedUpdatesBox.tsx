import Link from "next/link";
import { ArrowRight, Newspaper } from "lucide-react";
import { Badge } from "@/components/ui/Primitives";
import { formatISTDate } from "@/lib/date";
import { COURSE_TAG_LABELS, isUpdateCourseTag } from "@/lib/updates";
import { getCachedPublishedUpdates } from "@/lib/supabase/publicCache";

export async function RelatedUpdatesBox({
  courseSlug,
  heading = "Related ICSI updates",
}: {
  courseSlug: string;
  heading?: string;
}) {
  const { items } = await getCachedPublishedUpdates(30);
  const tag = courseSlug.toLowerCase();
  const matches = items
    .filter((u) => u.course_tag === tag || u.course_tag === "all")
    .slice(0, 3);

  if (matches.length === 0) return null;

  return (
    <section className="rounded-3xl border border-border bg-surface p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
          <Newspaper className="h-5 w-5 text-primary-text" aria-hidden="true" />
          {heading}
        </h2>
        <Link
          href="/updates"
          className="inline-flex items-center gap-1 text-xs font-semibold text-primary-text hover:underline"
        >
          All updates
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      <ul className="divide-y divide-border">
        {matches.map((u) => (
          <li key={u.id} className="py-3 first:pt-0 last:pb-0">
            <Link
              href={`/updates/${u.slug}`}
              className="group flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone="neutral">{u.category}</Badge>
                  {isUpdateCourseTag(u.course_tag) && u.course_tag !== "all" && (
                    <Badge tone="primary">{COURSE_TAG_LABELS[u.course_tag]}</Badge>
                  )}
                </div>
                <p className="text-sm font-semibold text-ink group-hover:text-primary-text leading-snug">
                  {u.title}
                </p>
              </div>
              <span className="shrink-0 text-[11px] font-medium text-ink-muted tabular-nums">
                {formatISTDate(u.published_at ?? u.updated_at)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
