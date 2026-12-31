import { notFound, permanentRedirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/validation";

export const dynamic = "force-dynamic";

/**
 * Legacy URL handler: permanently redirects /chapters/[id] (308) to the new
 * SEO chapter path /courses/[course]/[paper]/[chapter].
 */
export default async function LegacyChapterRedirectPage({
  params,
}: {
  params: Promise<{ chapterId: string }>;
}) {
  const { chapterId } = await params;
  if (!isUuid(chapterId)) notFound();

  const supabase = await createClient();
  const { data: chapter } = await supabase
    .from("chapters")
    .select("id, slug, paper_id")
    .eq("id", chapterId)
    .maybeSingle();

  if (!chapter) notFound();

  const { data: paper } = await supabase
    .from("papers")
    .select("slug, course_id")
    .eq("id", chapter.paper_id)
    .maybeSingle();

  if (!paper) notFound();

  const { data: course } = await supabase
    .from("courses")
    .select("slug")
    .eq("id", paper.course_id)
    .maybeSingle();

  if (!course) notFound();

  permanentRedirect(`/courses/${course.slug}/${paper.slug}/${chapter.slug}`);
}
