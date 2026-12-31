import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Clock,
  Download,
  ExternalLink,
  FileText,
  PlayCircle,
  Upload,
  Users,
} from "lucide-react";
import { Container, PageHeader } from "@/components/ui/Primitives";
import { ReportButton } from "@/components/ReportButton";
import { formatBytes } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/validation";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ chapterId: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { chapterId } = await params;
  if (!isUuid(chapterId)) return { title: "Chapter" };

  const supabase = await createClient();
  const { data: chapter } = await supabase
    .from("chapters")
    .select("title")
    .eq("id", chapterId)
    .maybeSingle();

  return {
    title: chapter?.title ?? "Chapter",
    description: chapter
      ? `Lectures, notes, and approved community submissions for ${chapter.title}.`
      : "Chapter study resources.",
  };
}

export default async function ChapterPage({ params }: PageProps) {
  const { chapterId } = await params;
  if (!isUuid(chapterId)) notFound();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: chapter } = await supabase
    .from("chapters")
    .select("id, paper_id, title, effort_hours, weightage, published")
    .eq("id", chapterId)
    .maybeSingle();

  if (!chapter) notFound();

  const [{ data: paper }, { data: lectures }, { data: notes }, communityRes] =
    await Promise.all([
      supabase
        .from("papers")
        .select("id, course_id, slug, code, title, group_name")
        .eq("id", chapter.paper_id)
        .maybeSingle(),
      supabase
        .from("lectures")
        .select("id, title, youtube_id, faculty, duration_minutes")
        .eq("chapter_id", chapterId)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
      supabase
        .from("notes")
        .select("id, title, source_url, author")
        .eq("chapter_id", chapterId)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
      supabase.rpc("get_approved_chapter_submissions", {
        p_chapter_id: chapterId,
      }),
    ]);

  const { data: course } = paper
    ? await supabase
        .from("courses")
        .select("slug, short_name, has_groups")
        .eq("id", paper.course_id)
        .maybeSingle()
    : { data: null };

  const lectureList = lectures ?? [];
  const noteList = notes ?? [];
  const communityList = communityRes.error ? [] : (communityRes.data ?? []);

  return (
    <>
      <PageHeader
        eyebrow={
          course && paper
            ? course.has_groups === false
              ? `${course.short_name} · Paper ${paper.code}`
              : `${course.short_name} · ${paper.group_name} · Paper ${paper.code}`
            : "Chapter resources"
        }
        title={chapter.title}
        description={`${Number(chapter.effort_hours)} estimated hrs${
          chapter.weightage > 0 ? ` · ${chapter.weightage}% exam weightage` : ""
        }${!chapter.published ? " · Draft preview (admin only)" : ""}`}
      />

      <Container className="py-10 md:py-14 space-y-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {course && paper ? (
            <Link
              href={`/courses/${course.slug}/${paper.slug}`}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary-text hover:underline"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Paper {paper.code}
            </Link>
          ) : (
            <Link
              href="/courses"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary-text hover:underline"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              All courses
            </Link>
          )}

          <Link
            href={`/contribute?chapter=${chapter.id}`}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            Share notes for this chapter
          </Link>
        </div>

        {/* Lectures */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-2xl font-bold text-ink">
              <PlayCircle className="h-6 w-6 text-primary-text" aria-hidden="true" />
              Video lectures
            </h2>
            <span className="text-xs font-semibold text-ink-muted tabular-nums">
              {lectureList.length}
            </span>
          </div>

          {lectureList.length === 0 ? (
            <div className="rounded-2xl border border-border bg-surface px-6 py-8 text-sm text-ink-muted">
              No lectures published for this chapter yet.
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              {lectureList.map((lec) => (
                <article
                  key={lec.id}
                  className="overflow-hidden rounded-3xl border border-border bg-surface"
                >
                  <div className="aspect-video w-full bg-black">
                    <iframe
                      src={`https://www.youtube-nocookie.com/embed/${lec.youtube_id}`}
                      title={lec.title}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      className="h-full w-full border-0"
                    />
                  </div>
                  <div className="flex items-start justify-between gap-3 p-4">
                    <div className="space-y-1 min-w-0">
                      <h3 className="text-base font-bold text-ink">{lec.title}</h3>
                      <p className="flex flex-wrap items-center gap-2.5 text-xs text-ink-muted">
                        {lec.faculty && <span>{lec.faculty}</span>}
                        {lec.duration_minutes && (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                            {lec.duration_minutes} min
                          </span>
                        )}
                      </p>
                    </div>
                    <ReportButton
                      itemType="lecture"
                      itemId={lec.id}
                      itemTitle={lec.title}
                      signedIn={Boolean(user)}
                    />
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Curated Notes */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-2xl font-bold text-ink">
              <FileText className="h-6 w-6 text-primary-text" aria-hidden="true" />
              Notes &amp; reference links
            </h2>
            <span className="text-xs font-semibold text-ink-muted tabular-nums">
              {noteList.length}
            </span>
          </div>

          {noteList.length === 0 ? (
            <div className="rounded-2xl border border-border bg-surface px-6 py-8 text-sm text-ink-muted">
              No curated note links published for this chapter yet.
            </div>
          ) : (
            <ul className="divide-y divide-border overflow-hidden rounded-3xl border border-border bg-surface">
              {noteList.map((note) => (
                <li
                  key={note.id}
                  className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-base font-semibold text-ink break-words">
                      {note.title}
                    </p>
                    {note.author && (
                      <p className="text-xs text-ink-muted">Source: {note.author}</p>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <a
                      href={note.source_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-white hover:bg-primary-hover"
                    >
                      Open
                      <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    </a>
                    <ReportButton
                      itemType="note"
                      itemId={note.id}
                      itemTitle={note.title}
                      signedIn={Boolean(user)}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Approved Community Notes */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-2xl font-bold text-ink">
              <Users className="h-6 w-6 text-success-text" aria-hidden="true" />
              Community notes
            </h2>
            <span className="text-xs font-semibold text-ink-muted tabular-nums">
              {communityList.length}
            </span>
          </div>

          {communityList.length === 0 ? (
            <div className="rounded-2xl border border-border bg-surface px-6 py-8 text-sm text-ink-muted flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <span>No approved community notes for this chapter yet.</span>
              <Link
                href={`/contribute?chapter=${chapter.id}`}
                className="font-semibold text-primary-text hover:underline"
              >
                Submit the first note →
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-border overflow-hidden rounded-3xl border border-border bg-surface">
              {communityList.map((sub) => (
                <li
                  key={sub.id}
                  className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-base font-semibold text-ink break-words">
                        {sub.title}
                      </p>
                      {sub.kind === "pdf" ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-primary-soft px-1.5 py-0.5 text-[10px] font-bold uppercase text-primary-text shrink-0">
                          PDF
                          {sub.file_size_bytes
                            ? ` · ${formatBytes(sub.file_size_bytes)}`
                            : ""}
                        </span>
                      ) : (
                        <span className="inline-flex rounded-md bg-surface-muted px-1.5 py-0.5 text-[10px] font-bold uppercase text-ink-muted shrink-0">
                          Link
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-ink-muted">
                      Contributed by <strong className="text-ink">{sub.contributor_name}</strong>
                      {sub.source_attribution
                        ? ` · Source: ${sub.source_attribution}`
                        : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {sub.kind === "pdf" ? (
                      <a
                        href={`/api/submissions/${sub.id}/file?download=1`}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-white hover:bg-primary-hover"
                      >
                        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        Download
                      </a>
                    ) : (
                      <a
                        href={sub.source_url ?? "#"}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-white hover:bg-primary-hover"
                      >
                        Open
                        <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      </a>
                    )}
                    <ReportButton
                      itemType="submission"
                      itemId={sub.id}
                      itemTitle={sub.title}
                      signedIn={Boolean(user)}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </Container>
    </>
  );
}
