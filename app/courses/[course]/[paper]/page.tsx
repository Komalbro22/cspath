import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Clock } from "lucide-react";
import {
  Badge,
  Container,
  DraftBanner,
  PageHeader,
} from "@/components/ui/Primitives";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ course: string; paper: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { course: courseSlug, paper: paperSlug } = await params;
  const supabase = await createClient();
  const { data: course } = await supabase
    .from("courses")
    .select("id, short_name")
    .eq("slug", courseSlug)
    .eq("published", true)
    .maybeSingle();

  if (!course) return { title: "Paper Chapters" };

  const { data: paper } = await supabase
    .from("papers")
    .select("code, title")
    .eq("course_id", course.id)
    .eq("slug", paperSlug)
    .eq("published", true)
    .maybeSingle();

  if (!paper) return { title: "Paper Chapters" };

  return {
    title: `${course.short_name} Paper ${paper.code}: ${paper.title}`,
    description: `Published chapters, lectures, and notes for ${paper.title}.`,
  };
}

export default async function PaperChaptersPage({ params }: PageProps) {
  const { course: courseSlug, paper: paperSlug } = await params;
  const supabase = await createClient();

  const { data: course } = await supabase
    .from("courses")
    .select("id, slug, name, short_name, has_groups")
    .eq("slug", courseSlug)
    .eq("published", true)
    .maybeSingle();

  if (!course) notFound();

  const { data: paper } = await supabase
    .from("papers")
    .select("id, slug, code, title, group_name, paper_type, is_elective")
    .eq("course_id", course.id)
    .eq("slug", paperSlug)
    .eq("published", true)
    .maybeSingle();

  if (!paper) notFound();

  const { data: chapters } = await supabase
    .from("chapters")
    .select("id, slug, title, effort_hours, weightage, sort_order")
    .eq("paper_id", paper.id)
    .eq("published", true)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  const chapterList = chapters ?? [];
  const totalHours =
    Math.round(
      chapterList.reduce((sum, ch) => sum + Number(ch.effort_hours), 0) * 10
    ) / 10;

  return (
    <>
      <PageHeader
        eyebrow={
          course.has_groups === false
            ? `${course.short_name} · Paper ${paper.code}`
            : `${course.short_name} · ${paper.group_name} · Paper ${paper.code}`
        }
        title={paper.title}
        description={
          chapterList.length > 0
            ? `${chapterList.length} published ${chapterList.length === 1 ? "chapter" : "chapters"} · ${totalHours} estimated study hours.`
            : "Chapters for this paper are being prepared and verified."
        }
      />

      <Container className="py-12 md:py-16 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href={`/courses/${course.slug}`}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary-text hover:underline"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to {course.short_name}
          </Link>
          {paper.is_elective && <Badge tone="primary">Elective paper</Badge>}
        </div>

        {chapterList.length === 0 ? (
          <DraftBanner title="Chapters coming soon">
            No chapters have been published for this paper yet. Check back soon.
          </DraftBanner>
        ) : (
          <section className="overflow-hidden rounded-3xl border border-border bg-surface">
            <div className="flex items-center justify-between border-b border-border bg-surface-muted/60 px-6 py-4">
              <h2 className="text-lg font-bold text-ink">Published chapters</h2>
              <span className="text-xs font-semibold text-ink-muted tabular-nums">
                {chapterList.length} {chapterList.length === 1 ? "chapter" : "chapters"}
              </span>
            </div>

            <ul className="divide-y divide-border">
              {chapterList.map((ch, idx) => (
                <li key={ch.id}>
                  <Link
                    href={`/courses/${course.slug}/${paper.slug}/${ch.slug}`}
                    className="flex flex-col gap-3 px-6 py-4 transition-colors hover:bg-surface-muted/40 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-border bg-bg text-xs font-bold text-ink-muted tabular-nums">
                        {idx + 1}
                      </span>
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-base font-semibold text-ink">
                          {ch.title}
                        </p>
                        <p className="flex flex-wrap items-center gap-3 text-xs text-ink-muted tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                            {Number(ch.effort_hours)} hrs
                          </span>
                          {ch.weightage > 0 && <span>{ch.weightage}% weightage</span>}
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 pl-11 text-xs font-semibold text-primary-text sm:pl-0">
                      Open chapter
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </Container>
    </>
  );
}
