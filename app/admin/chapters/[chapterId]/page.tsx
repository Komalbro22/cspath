import { notFound } from "next/navigation";
import { Download, ExternalLink, FileUp } from "lucide-react";
import { AdminActionForm } from "@/components/AdminActionForm";
import { AdminPdfUploadForm } from "@/components/admin/AdminPdfUploadForm";
import { ChapterFormatsManager } from "@/components/admin/ChapterFormatsManager";
import { ChapterQuestionsManager } from "@/components/admin/ChapterQuestionsManager";
import {
  ChapterQuizManager,
  type AdminQuizQuestionRow,
} from "@/components/admin/ChapterQuizManager";
import { ChapterSlugEditor } from "@/components/admin/ChapterSlugEditor";
import { StudyNoteEditor } from "@/components/admin/StudyNoteEditor";
import { SubmissionReviewControls } from "@/components/admin/SubmissionReviewControls";
import {
  Breadcrumbs,
  ConfirmDeleteButton,
  MoveOrderButton,
  PublishSwitch,
} from "@/components/admin/AdminPrimitives";
import { LectureForm } from "@/components/admin/LectureForm";
import { formatBytes } from "@/lib/format";
import { getFreshnessBadgeMeta, parseStoredUpdateNotes } from "@/lib/lectureNotes";
import { normalizeQuizOptions } from "@/lib/quiz";
import { formatSecondsToTimestamp } from "@/lib/validation";
import {
  createLectureAction,
  createNoteAction,
  deleteLectureAction,
  deleteNoteAction,
  swapOrderAction,
  toggleChapterPublishedAction,
  toggleLecturePublishedAction,
  toggleNotePublishedAction,
  updateLectureAction,
  updateNoteAction,
} from "@/lib/supabase/adminActions";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/validation";

export default async function AdminChapterContentPage({
  params,
}: {
  params: Promise<{ chapterId: string }>;
}) {
  const { chapterId } = await params;
  if (!isUuid(chapterId)) notFound();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: chapter } = await supabase
    .from("chapters")
    .select("*")
    .eq("id", chapterId)
    .maybeSingle();

  if (!chapter) notFound();

  const [
    { data: paper },
    { data: lectures },
    { data: notes },
    { data: pdfSubs },
    studyNoteRes,
    questionsRes,
    formatsRes,
    quizRes,
  ] = await Promise.all([
    supabase
      .from("papers")
      .select("id, course_id, code, title, slug")
      .eq("id", chapter.paper_id)
      .maybeSingle(),
    supabase
      .from("lectures")
      .select("*")
      .eq("chapter_id", chapterId)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("notes")
      .select("*")
      .eq("chapter_id", chapterId)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("submissions")
      .select("id, title, kind, source_url, original_filename, file_size_bytes, source_attribution, status, created_at")
      .eq("chapter_id", chapterId)
      .eq("kind", "pdf")
      .order("created_at", { ascending: false }),
    supabase
      .from("study_notes")
      .select("*")
      .eq("chapter_id", chapterId)
      .maybeSingle(),
    supabase
      .from("chapter_questions")
      .select("*")
      .eq("chapter_id", chapterId)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("chapter_formats")
      .select("*")
      .eq("chapter_id", chapterId)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("quiz_questions")
      .select("*")
      .eq("chapter_id", chapterId)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
  ]);

  const { data: course } = paper
    ? await supabase
        .from("courses")
        .select("id, short_name, slug")
        .eq("id", paper.course_id)
        .maybeSingle()
    : { data: null };

  const lectureList = lectures ?? [];
  const noteList = notes ?? [];
  const pdfList = pdfSubs ?? [];
  const existingStudyNote = studyNoteRes.error ? null : (studyNoteRes.data ?? null);
  const questionList = questionsRes.error ? [] : (questionsRes.data ?? []);
  const formatList = formatsRes.error ? [] : (formatsRes.data ?? []);
  const quizTableReady = !quizRes.error;
  const quizList: AdminQuizQuestionRow[] = quizRes.error
    ? []
    : (quizRes.data ?? []).map((row) => ({
        id: row.id,
        chapter_id: row.chapter_id,
        question_html: row.question_html,
        options: normalizeQuizOptions(row.options) ?? ["", "", "", ""],
        correct_index: row.correct_index,
        explanation_html: row.explanation_html,
        difficulty: row.difficulty,
        marks: row.marks,
        source: row.source,
        published: row.published,
        sort_order: row.sort_order,
      }));
  const publicChapterUrl =
    course && paper
      ? `/courses/${course.slug}/${paper.slug}/${chapter.slug}`
      : `/chapters/${chapter.id}`;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <Breadcrumbs
            items={[
              { label: "Overview", href: "/admin" },
              { label: "Courses", href: "/admin/courses" },
              ...(course
                ? [{ label: course.short_name, href: `/admin/courses/${course.id}` }]
                : []),
              ...(paper
                ? [{ label: `Paper ${paper.code}`, href: `/admin/papers/${paper.id}` }]
                : []),
              { label: chapter.title },
            ]}
          />
          <h1 className="text-3xl font-bold text-ink">{chapter.title}</h1>
          <p className="text-sm text-ink-muted tabular-nums">
            {Number(chapter.effort_hours)} effort hrs · {chapter.weightage}%
            weightage — paste only permitted YouTube URLs and verified note
            links.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href={publicChapterUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border-strong bg-surface px-3 text-xs font-semibold text-ink hover:bg-surface-muted"
          >
            Preview as student
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
          <PublishSwitch
            published={chapter.published}
            label={`Publish status for ${chapter.title}`}
            onToggle={async (val) => {
              "use server";
              return toggleChapterPublishedAction(chapter.id, chapter.paper_id, val);
            }}
          />
        </div>
      </div>

      {/* Chapter details & URL slug with 308 redirect warning */}
      <ChapterSlugEditor
        key={`${chapter.slug}-${chapter.updated_at}`}
        chapterId={chapter.id}
        paperId={chapter.paper_id}
        courseSlug={course?.slug}
        paperSlug={paper?.slug}
        initialTitle={chapter.title}
        initialSlug={chapter.slug}
        initialEffortHours={Number(chapter.effort_hours)}
        initialWeightage={chapter.weightage}
        published={chapter.published}
      />

      {/* Study notes (HTML, sanitized on server) */}
      <StudyNoteEditor
        key={existingStudyNote?.updated_at ?? "new-study-note"}
        chapterId={chapter.id}
        chapterTitle={chapter.title}
        publicNotesUrl={course && paper ? `${publicChapterUrl}/notes` : undefined}
        existingNote={existingStudyNote}
      />

      {/* Practice questions (/questions) */}
      <ChapterQuestionsManager
        chapterId={chapter.id}
        publicQuestionsUrl={
          course && paper ? `${publicChapterUrl}/questions` : undefined
        }
        questions={questionList}
      />

      {/* Formats (/formats) */}
      <ChapterFormatsManager
        chapterId={chapter.id}
        publicFormatsUrl={
          course && paper ? `${publicChapterUrl}/formats` : undefined
        }
        formats={formatList}
      />

      {/* Quiz MCQs (/quiz) */}
      <ChapterQuizManager
        chapterId={chapter.id}
        publicChapterUrl={publicChapterUrl}
        questions={quizList}
        tableReady={quizTableReady}
      />

      {/* Lectures */}
      <section className="rounded-3xl border border-border bg-surface p-5 sm:p-6 space-y-5">
        <h2 className="text-xl font-bold text-ink">YouTube lectures</h2>
        <LectureForm
          chapterId={chapter.id}
          action={createLectureAction}
          submitLabel="Add lecture"
          resetOnSuccess
        />

        {lectureList.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border bg-bg p-5 text-sm text-ink-muted">
            No lectures added yet. Paste any permitted YouTube URL above to
            preview and add it.
          </p>
        ) : (
          <ul className="space-y-3">
            {lectureList.map((lec, idx) => {
              const prev = idx > 0 ? lectureList[idx - 1] : null;
              const next = idx < lectureList.length - 1 ? lectureList[idx + 1] : null;
              return (
                <li
                  key={lec.id}
                  className="rounded-2xl border border-border bg-bg p-4 space-y-3"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={`https://img.youtube.com/vi/${lec.youtube_id}/mqdefault.jpg`}
                        alt={lec.title}
                        className="h-14 w-24 shrink-0 rounded-lg border border-border object-cover bg-surface-muted"
                        loading="lazy"
                      />
                      <div className="space-y-0.5 min-w-0">
                        <p className="text-sm font-bold text-ink truncate">
                          {lec.title}
                        </p>
                        <p className="text-xs text-ink-muted truncate">
                          ID: <code className="text-ink">{lec.youtube_id}</code>
                          {lec.faculty ? ` · ${lec.faculty}` : ""}
                          {lec.duration_minutes ? ` · ${lec.duration_minutes} min` : ""}
                          {lec.start_seconds || lec.end_seconds
                            ? ` · Clip ${lec.start_seconds ? formatSecondsToTimestamp(lec.start_seconds) : "0:00"}–${lec.end_seconds ? formatSecondsToTimestamp(lec.end_seconds) : "End"}`
                            : ""}
                        </p>
                        {(() => {
                          const badge = getFreshnessBadgeMeta(lec.freshness_status, lec.attempt_label);
                          const count = parseStoredUpdateNotes(lec.update_notes).length;
                          return (
                            <p className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px]">
                              <span
                                className={`inline-flex items-center rounded-full border px-2 py-0.5 font-semibold ${badge.className}`}
                              >
                                {badge.label}
                              </span>
                              {count > 0 && (
                                <span className="rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
                                  {count} update {count === 1 ? "note" : "notes"}
                                </span>
                              )}
                            </p>
                          );
                        })()}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <PublishSwitch
                        published={lec.published}
                        label={`Toggle publish for ${lec.title}`}
                        onToggle={async (val) => {
                          "use server";
                          return toggleLecturePublishedAction(lec.id, chapter.id, val);
                        }}
                      />
                      <MoveOrderButton
                        direction="up"
                        disabled={!prev}
                        label="Move lecture up"
                        onMove={async () => {
                          "use server";
                          return swapOrderAction("lectures", lec.id, prev!.id, [
                            `/admin/chapters/${chapter.id}`,
                          ]);
                        }}
                      />
                      <MoveOrderButton
                        direction="down"
                        disabled={!next}
                        label="Move lecture down"
                        onMove={async () => {
                          "use server";
                          return swapOrderAction("lectures", lec.id, next!.id, [
                            `/admin/chapters/${chapter.id}`,
                          ]);
                        }}
                      />
                      <ConfirmDeleteButton
                        itemName={lec.title}
                        cascadeWarning="Removes this lecture link from the chapter. The YouTube video itself is unaffected."
                        onConfirm={async () => {
                          "use server";
                          return deleteLectureAction(lec.id, chapter.id);
                        }}
                      />
                    </div>
                  </div>

                  <details className="rounded-xl border border-border bg-surface p-3">
                    <summary className="cursor-pointer text-xs font-semibold text-ink-muted">
                      Edit lecture
                    </summary>
                    <div className="pt-3">
                      <LectureForm
                        key={lec.updated_at}
                        chapterId={chapter.id}
                        existingLecture={lec}
                        action={updateLectureAction}
                        submitLabel="Save lecture"
                      />
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Notes */}
      <section className="rounded-3xl border border-border bg-surface p-5 sm:p-6 space-y-5">
        <h2 className="text-xl font-bold text-ink">Note links</h2>
        <AdminActionForm
          action={createNoteAction}
          submitLabel="Add note link"
          resetOnSuccess
        >
          <input type="hidden" name="chapter_id" value={chapter.id} />
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              name="title"
              required
              placeholder="Note title"
              className="h-10 rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink"
            />
            <input
              name="source_url"
              type="url"
              required
              placeholder="https://..."
              className="h-10 rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink"
            />
            <input
              name="author"
              placeholder="Author / source"
              className="h-10 rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink"
            />
          </div>
          <div className="block">
            <label className="inline-flex items-center gap-2 text-sm text-ink">
              <input type="checkbox" name="published" className="h-4 w-4 accent-primary" />
              Publish immediately
            </label>
          </div>
        </AdminActionForm>

        {noteList.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border bg-bg p-5 text-sm text-ink-muted">
            No note links added yet. Add a link to official ICSI material or
            owned/credited notes above.
          </p>
        ) : (
          <ul className="space-y-3">
            {noteList.map((note, idx) => {
              const prev = idx > 0 ? noteList[idx - 1] : null;
              const next = idx < noteList.length - 1 ? noteList[idx + 1] : null;
              return (
                <li
                  key={note.id}
                  className="rounded-2xl border border-border bg-bg p-4 space-y-3"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-0.5 min-w-0">
                      <a
                        href={note.source_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-sm font-bold text-primary-text hover:underline"
                      >
                        {note.title}
                        <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      </a>
                      <p className="text-xs text-ink-muted truncate">
                        {note.author ? `${note.author} · ` : ""}
                        {note.source_url}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <PublishSwitch
                        published={note.published}
                        label={`Toggle publish for ${note.title}`}
                        onToggle={async (val) => {
                          "use server";
                          return toggleNotePublishedAction(note.id, chapter.id, val);
                        }}
                      />
                      <MoveOrderButton
                        direction="up"
                        disabled={!prev}
                        label="Move note up"
                        onMove={async () => {
                          "use server";
                          return swapOrderAction("notes", note.id, prev!.id, [
                            `/admin/chapters/${chapter.id}`,
                          ]);
                        }}
                      />
                      <MoveOrderButton
                        direction="down"
                        disabled={!next}
                        label="Move note down"
                        onMove={async () => {
                          "use server";
                          return swapOrderAction("notes", note.id, next!.id, [
                            `/admin/chapters/${chapter.id}`,
                          ]);
                        }}
                      />
                      <ConfirmDeleteButton
                        itemName={note.title}
                        cascadeWarning="Removes this note link from the chapter. The external URL is unaffected."
                        onConfirm={async () => {
                          "use server";
                          return deleteNoteAction(note.id, chapter.id);
                        }}
                      />
                    </div>
                  </div>

                  <details className="rounded-xl border border-border bg-surface p-3">
                    <summary className="cursor-pointer text-xs font-semibold text-ink-muted">
                      Edit note link
                    </summary>
                    <div className="pt-3">
                      <AdminActionForm
                        key={note.updated_at}
                        action={updateNoteAction}
                        submitLabel="Save note"
                      >
                        <input type="hidden" name="id" value={note.id} />
                        <input type="hidden" name="chapter_id" value={chapter.id} />
                        <div className="grid gap-3 sm:grid-cols-3">
                          <input
                            name="title"
                            defaultValue={note.title}
                            required
                            className="h-9 rounded-lg border border-border-strong bg-bg px-3 text-sm text-ink"
                          />
                          <input
                            name="source_url"
                            type="url"
                            defaultValue={note.source_url}
                            required
                            className="h-9 rounded-lg border border-border-strong bg-bg px-3 text-sm text-ink"
                          />
                          <input
                            name="author"
                            defaultValue={note.author}
                            className="h-9 rounded-lg border border-border-strong bg-bg px-3 text-sm text-ink"
                          />
                        </div>
                      </AdminActionForm>
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Upload PDF directly (private bucket, served via 60s signed download URLs) */}
      <section className="rounded-3xl border border-border bg-surface p-5 sm:p-6 space-y-5">
        <div className="space-y-1">
          <h2 className="flex items-center gap-2 text-xl font-bold text-ink">
            <FileUp className="h-5 w-5 text-primary-text" aria-hidden="true" />
            Upload PDF notes
          </h2>
          <p className="text-xs text-ink-muted">
            PDFs (max 10 MB) are stored in the private{" "}
            <code>submission-files</code> bucket and served to students via
            short-lived signed Download links. Works on both draft and published
            chapters.
          </p>
        </div>

        {user && (
          <AdminPdfUploadForm adminUserId={user.id} chapterId={chapter.id} />
        )}

        {pdfList.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border bg-bg p-5 text-sm text-ink-muted">
            No PDFs uploaded for this chapter yet.
          </p>
        ) : (
          <ul className="space-y-3">
            {pdfList.map((pdf) => (
              <li
                key={pdf.id}
                className="flex flex-col gap-3 rounded-2xl border border-border bg-bg p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold text-ink break-words">
                      {pdf.title}
                    </p>
                    <span className="rounded-md bg-primary-soft px-1.5 py-0.5 text-[10px] font-bold uppercase text-primary-text">
                      PDF · {formatBytes(pdf.file_size_bytes)}
                    </span>
                    <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[11px] font-semibold capitalize text-ink-muted">
                      {pdf.status}
                    </span>
                  </div>
                  {pdf.source_attribution && (
                    <p className="text-xs text-ink-muted">
                      Source: {pdf.source_attribution}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <a
                    href={`/api/submissions/${pdf.id}/file?download=1`}
                    className="inline-flex h-8 items-center gap-1 rounded-lg bg-primary px-3 text-xs font-semibold text-white hover:bg-primary-hover"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Download
                  </a>
                  <SubmissionReviewControls
                    submissionId={pdf.id}
                    title={pdf.title}
                    currentStatus={pdf.status}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
