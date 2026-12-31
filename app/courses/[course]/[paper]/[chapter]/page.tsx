import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  Clock,
  Download,
  ExternalLink,
  FileCode2,
  FileText,
  HelpCircle,
  PlayCircle,
  Upload,
  Users,
} from "lucide-react";
import { ChapterTabsShell } from "@/components/ChapterTabsShell";
import { ReportButton } from "@/components/ReportButton";
import { formatBytes } from "@/lib/format";
import { resolveChapterBySlugs } from "@/lib/supabase/chapterQueries";
import { createClient } from "@/lib/supabase/server";
import { siteConfig } from "@/lib/siteConfig";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ course: string; paper: string; chapter: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { course, paper, chapter } = await params;
  const resolved = await resolveChapterBySlugs(course, paper, chapter);
  if (resolved.status !== "ok") return { title: "Chapter" };

  const { ctx } = resolved;
  const canonical = `${siteConfig.url}${ctx.basePath}`;
  const description = `Lectures, notes, PDFs, and study resources for ${ctx.chapter.title} (${ctx.course.short_name} Paper ${ctx.paper.code}).`;

  return {
    title: `${ctx.chapter.title} — ${ctx.course.short_name} Paper ${ctx.paper.code}`,
    description,
    alternates: { canonical },
    openGraph: {
      title: `${ctx.chapter.title} — ${ctx.course.short_name} Paper ${ctx.paper.code}`,
      description,
      url: canonical,
      type: "article",
    },
    ...(ctx.isDraftPreview ? { robots: { index: false, follow: false } } : {}),
  };
}

export default async function ChapterOverviewPage({ params }: PageProps) {
  const { course, paper, chapter } = await params;
  const resolved = await resolveChapterBySlugs(course, paper, chapter);

  if (resolved.status === "redirect") permanentRedirect(resolved.redirectTo);
  if (resolved.status === "not_found") notFound();

  const { ctx } = resolved;
  const supabase = await createClient();

  const [{ data: lectures }, { data: notes }, communityRes] = await Promise.all([
    supabase
      .from("lectures")
      .select("id, title, youtube_id, faculty, duration_minutes")
      .eq("chapter_id", ctx.chapter.id)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("notes")
      .select("id, title, source_url, author")
      .eq("chapter_id", ctx.chapter.id)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase.rpc("get_approved_chapter_submissions", {
      p_chapter_id: ctx.chapter.id,
    }),
  ]);

  const lectureList = lectures ?? [];
  const noteList = notes ?? [];
  const communityList = communityRes.error ? [] : (communityRes.data ?? []);

  const quickLinks = [
    ctx.tabs.hasNote && {
      href: `${ctx.basePath}/notes`,
      label: "Study notes",
      sub: ctx.tabs.noteIsDraft ? "Draft preview" : "Formatted, printable summary",
      icon: BookOpen,
    },
    ctx.tabs.questionsCount > 0 && {
      href: `${ctx.basePath}/questions`,
      label: "Questions",
      sub: `${ctx.tabs.questionsCount} Q&A with hidden answers`,
      icon: HelpCircle,
    },
    ctx.tabs.formatsCount > 0 && {
      href: `${ctx.basePath}/formats`,
      label: "Formats",
      sub: `${ctx.tabs.formatsCount} drafting ${ctx.tabs.formatsCount === 1 ? "format" : "formats"}`,
      icon: FileCode2,
    },
  ].filter(Boolean) as {
    href: string;
    label: string;
    sub: string;
    icon: typeof BookOpen;
  }[];

  return (
    <ChapterTabsShell ctx={ctx} activeTab="overview">
      <div className="mx-auto max-w-4xl space-y-10">
        {/* 1. Video lectures first */}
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
            <div className="rounded-2xl border border-border bg-surface px-5 py-4 text-sm text-ink-muted">
              No video lectures published for this chapter yet.
            </div>
          ) : (
            <div
              className={
                lectureList.length === 1
                  ? ""
                  : "grid gap-5 md:grid-cols-2"
              }
            >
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
                  <div className="flex items-start justify-between gap-3 p-4 sm:p-5">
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
                      signedIn={ctx.hasSignedInUser}
                    />
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* 2. Study notes, questions & formats */}
        {quickLinks.length > 0 && (
          <section className="space-y-4">
            <h2 className="flex items-center gap-2 text-2xl font-bold text-ink">
              <BookOpen className="h-6 w-6 text-primary-text" aria-hidden="true" />
              Study notes &amp; practice
            </h2>
            <div
              className={
                quickLinks.length === 1
                  ? "grid gap-4"
                  : quickLinks.length === 2
                    ? "grid gap-4 sm:grid-cols-2"
                    : "grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
              }
            >
              {quickLinks.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="group flex items-center justify-between gap-4 rounded-2xl border border-border bg-surface p-5 transition-colors hover:border-primary/40 hover:bg-surface-muted/50"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary-text">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-base font-bold text-ink group-hover:text-primary-text">
                          {item.label}
                        </p>
                        <p className="text-xs text-ink-muted">{item.sub}</p>
                      </div>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-primary-text">
                      <span className="hidden sm:inline">Open</span>
                      <ArrowRight
                        className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        {/* 3. Curated Notes & reference links */}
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
            <div className="rounded-2xl border border-border bg-surface px-5 py-4 text-sm text-ink-muted">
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
                      signedIn={ctx.hasSignedInUser}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* 4. Approved Community Notes & PDFs */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-2xl font-bold text-ink">
              <Users className="h-6 w-6 text-success-text" aria-hidden="true" />
              PDFs &amp; community notes
              <span className="ml-1 text-xs font-semibold text-ink-muted tabular-nums">
                ({communityList.length})
              </span>
            </h2>
            <Link
              href={`/contribute?chapter=${ctx.chapter.id}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border-strong bg-surface px-3.5 text-xs font-semibold text-ink transition-colors hover:bg-surface-muted"
            >
              <Upload className="h-3.5 w-3.5 text-primary-text" aria-hidden="true" />
              Share notes
            </Link>
          </div>

          {communityList.length === 0 ? (
            <div className="rounded-2xl border border-border bg-surface px-6 py-6 text-sm text-ink-muted flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <span>No approved PDFs or community notes for this chapter yet.</span>
              <Link
                href={`/contribute?chapter=${ctx.chapter.id}`}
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
                      signedIn={ctx.hasSignedInUser}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </ChapterTabsShell>
  );
}
