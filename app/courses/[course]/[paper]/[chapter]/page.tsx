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
import { ChapterProgressControl } from "@/components/ChapterProgressControl";
import { ReportButton } from "@/components/ReportButton";
import { SuggestLectureButton } from "@/components/SuggestLectureButton";
import { RelatedUpdatesBox } from "@/components/RelatedUpdatesBox";
import { formatBytes } from "@/lib/format";
import {
  UPDATE_NOTE_TYPE_META,
  getFreshnessBadgeMeta,
  parseStoredUpdateNotes,
} from "@/lib/lectureNotes";
import { type ChapterProgressStatus } from "@/lib/progress";
import { getAuthContext } from "@/lib/supabase/queries";
import { resolveChapterBySlugs } from "@/lib/supabase/chapterQueries";
import {
  getCachedChapterOverviewContent,
  getCachedContentCoverage,
} from "@/lib/supabase/publicCache";
import { createClient } from "@/lib/supabase/server";
import { siteConfig } from "@/lib/siteConfig";
import { buildYouTubeEmbedUrl, formatSecondsToTimestamp } from "@/lib/validation";
import type { LectureRow } from "@/lib/supabase/types";

type PageProps = {
  params: Promise<{ course: string; paper: string; chapter: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { course, paper, chapter } = await params;
  const [resolved, coverage] = await Promise.all([
    resolveChapterBySlugs(course, paper, chapter),
    getCachedContentCoverage(),
  ]);
  if (resolved.status !== "ok") return { title: "Chapter" };

  const { ctx } = resolved;
  const canonical = `${siteConfig.url}${ctx.basePath}`;
  const description = `Lectures, notes, PDFs, and study resources for ${ctx.chapter.title} (${ctx.course.short_name} Paper ${ctx.paper.code}).`;
  const hasContent = coverage.chapterIds.includes(ctx.chapter.id);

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
    ...(ctx.isDraftPreview
      ? { robots: { index: false, follow: false } }
      : hasContent
        ? {}
        : { robots: { index: false, follow: true } }),
  };
}

export default async function ChapterOverviewPage({ params }: PageProps) {
  const { course, paper, chapter } = await params;
  const resolved = await resolveChapterBySlugs(course, paper, chapter);

  if (resolved.status === "redirect") permanentRedirect(resolved.redirectTo);
  if (resolved.status === "not_found") notFound();

  const { ctx } = resolved;

  let lectureList: Array<
    Pick<
      LectureRow,
      | "id"
      | "title"
      | "youtube_id"
      | "faculty"
      | "duration_minutes"
      | "start_seconds"
      | "end_seconds"
      | "freshness_status"
      | "attempt_label"
      | "coverage_note"
      | "update_notes"
      | "suggested_by_name"
    >
  > = [];
  let noteList: Array<{ id: string; title: string; source_url: string; author: string }> = [];
  let communityList: Array<{
    id: string;
    kind: string;
    title: string;
    source_url: string | null;
    original_filename: string | null;
    file_size_bytes: number | null;
    contributor_name: string;
    source_attribution: string;
    created_at: string;
  }> = [];

  if (!ctx.isAdmin) {
    const cached = await getCachedChapterOverviewContent(ctx.chapter.id);
    lectureList = cached.lectures;
    noteList = cached.notes;
    communityList = cached.community;
  } else {
    const supabase = await createClient();
    const [lecRes, noteRes, commRes] = await Promise.all([
      supabase
        .from("lectures")
        .select(
          "id, title, youtube_id, faculty, duration_minutes, start_seconds, end_seconds, freshness_status, attempt_label, coverage_note, update_notes, suggested_by_name"
        )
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

    if (lecRes.error) {
      const fb = await supabase
        .from("lectures")
        .select("id, title, youtube_id, faculty, duration_minutes, start_seconds, end_seconds, suggested_by_name")
        .eq("chapter_id", ctx.chapter.id)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true });
      if (!fb.error) {
        lectureList = (fb.data ?? []).map((l) => ({
          ...l,
          freshness_status: "unknown",
          attempt_label: null,
          coverage_note: "",
          update_notes: [],
        }));
      } else {
        const fb2 = await supabase
          .from("lectures")
          .select("id, title, youtube_id, faculty, duration_minutes")
          .eq("chapter_id", ctx.chapter.id)
          .order("sort_order", { ascending: true })
          .order("created_at", { ascending: true });
        lectureList = (fb2.data ?? []).map((l) => ({
          ...l,
          start_seconds: null,
          end_seconds: null,
          freshness_status: "unknown",
          attempt_label: null,
          coverage_note: "",
          update_notes: [],
          suggested_by_name: null,
        }));
      }
    } else {
      lectureList = lecRes.data ?? [];
    }
    noteList = noteRes.data ?? [];
    communityList = commRes.error ? [] : (commRes.data ?? []);
  }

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
    ctx.tabs.quizCount > 0 && {
      href: `${ctx.basePath}/quiz`,
      label: "Quiz",
      sub: `${ctx.tabs.quizCount} MCQ ${ctx.tabs.quizCount === 1 ? "question" : "questions"} · 10-Q session`,
      icon: HelpCircle,
    },
  ].filter(Boolean) as {
    href: string;
    label: string;
    sub: string;
    icon: typeof BookOpen;
  }[];

  // Fetch caller's own chapter_progress row only when signed in (never cached).
  let progressReady = false;
  let myProgress: {
    status: ChapterProgressStatus;
    next_revision_due_at: string | null;
    revision_count: number;
  } = {
    status: "not_started",
    next_revision_due_at: null,
    revision_count: 0,
  };

  if (ctx.hasSignedInUser) {
    const auth = await getAuthContext();
    if (auth) {
      const supabase = await createClient();
      const { data: progRow, error: progErr } = await supabase
        .from("chapter_progress")
        .select("status, next_revision_due_at, revision_count")
        .eq("user_id", auth.user.id)
        .eq("chapter_id", ctx.chapter.id)
        .maybeSingle();

      if (!progErr) {
        progressReady = true;
        if (progRow) {
          myProgress = {
            status: progRow.status,
            next_revision_due_at: progRow.next_revision_due_at,
            revision_count: progRow.revision_count,
          };
        }
      }
    }
  }

  return (
    <ChapterTabsShell ctx={ctx} activeTab="overview">
      <div className="mx-auto max-w-4xl space-y-10">
        {ctx.hasSignedInUser && progressReady && (
          <ChapterProgressControl
            chapterId={ctx.chapter.id}
            chapterPath={ctx.basePath}
            initialStatus={myProgress.status}
            initialNextDue={myProgress.next_revision_due_at}
            initialRevisionCount={myProgress.revision_count}
          />
        )}

        {/* 1. Video lectures first */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <h2 className="flex items-center gap-2 text-2xl font-bold text-ink">
                <PlayCircle className="h-6 w-6 text-primary-text" aria-hidden="true" />
                Video lectures
              </h2>
              <span className="text-xs font-semibold text-ink-muted tabular-nums">
                {lectureList.length}
              </span>
            </div>
            <SuggestLectureButton
              chapterId={ctx.chapter.id}
              chapterTitle={ctx.chapter.title}
              chapterPath={ctx.basePath}
              signedIn={ctx.hasSignedInUser}
            />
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
              {lectureList.map((lec) => {
                const badge = getFreshnessBadgeMeta(
                  lec.freshness_status,
                  lec.attempt_label
                );
                const updateNotes = parseStoredUpdateNotes(lec.update_notes);
                const coverageNote = lec.coverage_note?.trim() ?? "";

                return (
                  <article
                    key={lec.id}
                    className="overflow-hidden rounded-3xl border border-border bg-surface"
                  >
                    <div className="aspect-video w-full bg-black">
                      <iframe
                        src={buildYouTubeEmbedUrl(
                          lec.youtube_id,
                          lec.start_seconds,
                          lec.end_seconds
                        )}
                        title={lec.title}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        loading="lazy"
                        className="h-full w-full border-0"
                      />
                    </div>
                    <div className="space-y-3 p-4 sm:p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold leading-snug ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                          </div>
                          <h3 className="text-base font-bold text-ink">{lec.title}</h3>
                          {coverageNote && (
                            <p className="text-xs leading-relaxed text-ink-muted">
                              {coverageNote}
                            </p>
                          )}
                          <p className="flex flex-wrap items-center gap-2.5 text-xs text-ink-muted">
                            {lec.faculty && <span>{lec.faculty}</span>}
                            {lec.duration_minutes && (
                              <span className="inline-flex items-center gap-1 tabular-nums">
                                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                                {lec.duration_minutes} min
                              </span>
                            )}
                            {(lec.start_seconds || lec.end_seconds) && (
                              <span className="rounded-md bg-primary-soft px-2 py-0.5 text-[11px] font-semibold text-primary-text tabular-nums">
                                {lec.start_seconds && lec.end_seconds
                                  ? `Clip: ${formatSecondsToTimestamp(lec.start_seconds)} – ${formatSecondsToTimestamp(lec.end_seconds)}`
                                  : lec.start_seconds
                                    ? `Starts at ${formatSecondsToTimestamp(lec.start_seconds)}`
                                    : `Ends at ${formatSecondsToTimestamp(lec.end_seconds!)}`}
                              </span>
                            )}
                          </p>
                          {lec.suggested_by_name && (
                            <p className="text-[11px] font-medium text-ink-muted">
                              Suggested by{" "}
                              <span className="font-semibold text-ink">
                                {lec.suggested_by_name}
                              </span>
                            </p>
                          )}
                        </div>
                        <ReportButton
                          itemType="lecture"
                          itemId={lec.id}
                          itemTitle={lec.title}
                          signedIn={ctx.hasSignedInUser}
                        />
                      </div>

                      {updateNotes.length > 0 && (
                        <details className="group rounded-2xl border border-amber-200 bg-amber-50/50 dark:border-amber-800/70 dark:bg-amber-950/30">
                          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-bold text-amber-950 dark:text-amber-200">
                            <span>
                              ⚠️ Updates &amp; missing points ({updateNotes.length})
                            </span>
                            <span className="text-[11px] font-semibold opacity-75 group-open:hidden">
                              View
                            </span>
                            <span className="hidden text-[11px] font-semibold opacity-75 group-open:inline">
                              Hide
                            </span>
                          </summary>
                          <ul className="space-y-2 border-t border-amber-200/80 p-3 dark:border-amber-800/60">
                            {updateNotes.map((note, idx) => {
                              const meta = UPDATE_NOTE_TYPE_META[note.type];
                              return (
                                <li
                                  key={idx}
                                  className={`rounded-xl border px-3 py-2.5 text-xs space-y-1 ${meta.className}`}
                                >
                                  <p className="flex flex-wrap items-center gap-1.5 font-semibold">
                                    <span aria-hidden="true">{meta.icon}</span>
                                    <span>{meta.label}</span>
                                  </p>
                                  <p className="font-bold text-ink">{note.title}</p>
                                  <p className="leading-relaxed text-ink/90 whitespace-pre-line">
                                    {note.detail}
                                  </p>
                                  {(note.effective_from || note.source_url || note.source_name) && (
                                    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-[11px] text-ink-muted">
                                      {note.effective_from && (
                                        <span>Effective: {note.effective_from}</span>
                                      )}
                                      {note.source_url ? (
                                        <a
                                          href={note.source_url}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1 font-semibold text-primary-text hover:underline"
                                        >
                                          {note.source_name || "Official source"}
                                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                                        </a>
                                      ) : note.source_name ? (
                                        <span>Source: {note.source_name}</span>
                                      ) : null}
                                    </p>
                                  )}
                                </li>
                              );
                            })}
                          </ul>
                        </details>
                      )}
                    </div>
                  </article>
                );
              })}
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

        <RelatedUpdatesBox courseSlug={ctx.course.slug} />
      </div>
    </ChapterTabsShell>
  );
}
