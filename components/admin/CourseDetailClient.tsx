"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Eye, X } from "lucide-react";
import { Badge } from "@/components/ui/Primitives";
import {
  ConfirmDeleteButton,
  MoveOrderButton,
  PublishSwitch,
} from "@/components/admin/AdminPrimitives";
import { AdminSearchInput } from "@/components/admin/BulkChapterHelper";
import { PaperForm } from "@/components/admin/PaperForm";
import {
  deleteElectiveSlotAction,
  deletePaperAction,
  swapOrderAction,
  togglePaperPublishedAction,
  updatePaperAction,
} from "@/lib/supabase/adminActions";
import type { ElectiveSlotRow, PaperRow } from "@/lib/supabase/types";

export function CourseDetailClient({
  courseId,
  courseName,
  hasGroups = true,
  slots,
  papers,
  chapterCounts,
}: {
  courseId: string;
  courseName: string;
  hasGroups?: boolean;
  slots: ElectiveSlotRow[];
  papers: PaperRow[];
  chapterCounts: Record<string, number>;
}) {
  const [query, setQuery] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);

  const q = query.trim().toLowerCase();
  const match = (p: PaperRow) =>
    !q || p.title.toLowerCase().includes(q) || p.code.toLowerCase().includes(q);

  const renderGroup = (groupNum: 1 | 2 | "all") => {
    const compulsory = papers
      .filter(
        (p) =>
          (groupNum === "all" || p.group_number === groupNum) &&
          p.paper_type === "compulsory"
      )
      .sort((a, b) => a.sort_order - b.sort_order || a.paper_number - b.paper_number);

    const groupSlots = slots
      .filter((s) => groupNum === "all" || s.group_number === groupNum)
      .sort((a, b) => a.paper_number - b.paper_number);

    const visibleComp = compulsory.filter(match);
    const heading = groupNum === "all" ? "Subjects" : `Group ${groupNum}`;

    return (
      <section className="rounded-3xl border border-border bg-surface p-5 space-y-5">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <h2 className="text-xl font-bold text-ink">{heading}</h2>
          <span className="text-xs font-semibold text-ink-muted tabular-nums">
            {compulsory.length} compulsory · {groupSlots.length}{" "}
            {groupSlots.length === 1 ? "slot" : "slots"}
          </span>
        </div>

        {/* Compulsory papers */}
        <div className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            Compulsory papers
          </h3>
          {visibleComp.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border bg-bg p-4 text-xs text-ink-muted">
              {compulsory.length === 0
                ? "No compulsory papers in this group yet. Use the Add paper form above."
                : "No compulsory papers match your search."}
            </p>
          ) : (
            visibleComp.map((paper) => {
              const idx = compulsory.findIndex((p) => p.id === paper.id);
              const prev = idx > 0 ? compulsory[idx - 1] : null;
              const next = idx < compulsory.length - 1 ? compulsory[idx + 1] : null;
              const chCount = chapterCounts[paper.id] ?? 0;

              return (
                <article
                  key={paper.id}
                  className="rounded-2xl border border-border bg-bg p-4 space-y-3"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex rounded-md bg-surface px-2 py-0.5 font-mono text-xs font-bold text-ink border border-border">
                          {paper.code}
                        </span>
                        <span className="text-xs text-ink-muted tabular-nums">
                          {chCount} {chCount === 1 ? "chapter" : "chapters"}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-ink leading-snug">
                        {paper.title}
                      </h4>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <PublishSwitch
                      published={paper.published}
                      label={`Toggle publish for ${paper.title}`}
                      onToggle={(val) =>
                        togglePaperPublishedAction(paper.id, courseId, val)
                      }
                    />
                    <MoveOrderButton
                      direction="up"
                      disabled={!prev}
                      label="Move paper up"
                      onMove={() =>
                        swapOrderAction("papers", paper.id, prev!.id, [
                          `/admin/courses/${courseId}`,
                        ])
                      }
                    />
                    <MoveOrderButton
                      direction="down"
                      disabled={!next}
                      label="Move paper down"
                      onMove={() =>
                        swapOrderAction("papers", paper.id, next!.id, [
                          `/admin/courses/${courseId}`,
                        ])
                      }
                    />
                    <Link
                      href={`/admin/papers/${paper.id}`}
                      className="inline-flex h-8 items-center gap-1 rounded-lg bg-primary px-3 text-xs font-semibold text-white hover:bg-primary-hover"
                    >
                      Chapters
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                    <ConfirmDeleteButton
                      itemName={`Paper ${paper.code}: ${paper.title}`}
                      cascadeWarning={`Deleting this paper also deletes ${chCount} chapter(s) and all lectures/notes inside them. Blocked if any student has selected this paper—unpublish instead.`}
                      onConfirm={() => deletePaperAction(paper.id, courseId)}
                    />
                  </div>

                  <details className="rounded-xl border border-border bg-surface p-3">
                    <summary className="cursor-pointer text-xs font-semibold text-ink-muted">
                      Edit paper
                    </summary>
                    <div className="pt-3">
                      <PaperForm
                        key={paper.updated_at}
                        courseId={courseId}
                        hasGroups={hasGroups}
                        slots={slots}
                        existingPaper={paper}
                        action={updatePaperAction}
                        submitLabel="Save paper"
                      />
                    </div>
                  </details>
                </article>
              );
            })
          )}
        </div>

        {/* Elective slots */}
        <div className="space-y-3 pt-2 border-t border-border">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            Elective slots
          </h3>
          {groupSlots.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border bg-bg p-4 text-xs text-ink-muted">
              {groupNum === "all"
                ? "No elective slots added for this course."
                : `No elective slots in Group ${groupNum}.`}
            </p>
          ) : (
            groupSlots.map((slot) => {
              const options = papers
                .filter((p) => p.paper_type === "elective" && p.slot_id === slot.id)
                .sort((a, b) => (a.option_number ?? 0) - (b.option_number ?? 0));
              const visibleOptions = options.filter(match);

              return (
                <div
                  key={slot.id}
                  className="rounded-2xl border border-border bg-surface-muted/50 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="primary">Paper {slot.paper_number}</Badge>
                      <span className="text-sm font-bold text-ink">
                        {slot.label}
                      </span>
                      <span className="text-xs text-ink-muted tabular-nums">
                        ({options.length} {options.length === 1 ? "option" : "options"})
                      </span>
                    </div>
                    <ConfirmDeleteButton
                      itemName={slot.label}
                      label="Delete slot"
                      cascadeWarning="Blocked if any elective options exist inside this slot. Remove or unpublish them first."
                      onConfirm={() => deleteElectiveSlotAction(slot.id, courseId)}
                    />
                  </div>

                  {visibleOptions.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-border bg-surface p-3 text-xs text-ink-muted">
                      {options.length === 0
                        ? `No options added yet. Use Add paper → Elective option → ${slot.label} to create ${slot.paper_number}.1, ${slot.paper_number}.2...`
                        : "No elective options match your search."}
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {visibleOptions.map((opt) => {
                        const chCount = chapterCounts[opt.id] ?? 0;
                        return (
                          <li
                            key={opt.id}
                            className="rounded-xl border border-border bg-surface p-3 space-y-2.5"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="space-y-0.5 min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="rounded bg-primary-soft px-1.5 py-0.5 font-mono text-xs font-bold text-primary-text">
                                    {opt.code}
                                  </span>
                                  <span className="text-xs text-ink-muted tabular-nums">
                                    {chCount} ch
                                  </span>
                                </div>
                                <p className="text-sm font-semibold text-ink">
                                  {opt.title}
                                </p>
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <PublishSwitch
                                published={opt.published}
                                label={`Toggle publish for ${opt.code}`}
                                onToggle={(val) =>
                                  togglePaperPublishedAction(opt.id, courseId, val)
                                }
                              />
                              <Link
                                href={`/admin/papers/${opt.id}`}
                                className="inline-flex h-8 items-center gap-1 rounded-lg bg-primary px-2.5 text-xs font-semibold text-white hover:bg-primary-hover"
                              >
                                Chapters
                                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                              </Link>
                              <ConfirmDeleteButton
                                itemName={`${opt.code} ${opt.title}`}
                                cascadeWarning={`Deleting this elective also deletes ${chCount} chapter(s) under it. Blocked if any student selected this elective—unpublish it instead.`}
                                onConfirm={() => deletePaperAction(opt.id, courseId)}
                              />
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <AdminSearchInput
          value={query}
          onChange={setQuery}
          placeholder="Search papers by title or code..."
        />
        <button
          type="button"
          onClick={() => setPreviewOpen(true)}
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-border-strong bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-muted cursor-pointer"
        >
          <Eye className="h-4 w-4 text-primary-text" aria-hidden="true" />
          Preview as student
        </button>
      </div>

      {hasGroups ? (
        <div className="grid gap-6 lg:grid-cols-2">
          {renderGroup(1)}
          {renderGroup(2)}
        </div>
      ) : (
        renderGroup("all")
      )}

      {/* Preview as student modal */}
      {previewOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="student-preview-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-border bg-surface p-6 shadow-xl space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-border pb-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-primary-text">
                  Student preview (published only)
                </p>
                <h3 id="student-preview-title" className="text-xl font-bold text-ink">
                  {courseName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                aria-label="Close preview"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-bg text-ink cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {(hasGroups ? ([1, 2] as const) : (["all"] as const)).map((g) => {
              const pubComp = papers.filter(
                (p) =>
                  (g === "all" || p.group_number === g) &&
                  p.paper_type === "compulsory" &&
                  p.published
              );
              const gSlots = slots.filter(
                (s) => g === "all" || s.group_number === g
              );
              return (
                <div key={String(g)} className="space-y-2.5">
                  <h4 className="text-sm font-bold text-ink">
                    {g === "all" ? "Subjects" : `Group ${g}`}
                  </h4>
                  {pubComp.length === 0 && gSlots.length === 0 ? (
                    <p className="text-xs text-ink-muted">
                      {g === "all"
                        ? "Nothing published yet."
                        : `Nothing published in Group ${g}.`}
                    </p>
                  ) : (
                    <ul className="space-y-1.5 text-sm">
                      {pubComp.map((p) => (
                        <li
                          key={p.id}
                          className="rounded-xl border border-border bg-bg px-3.5 py-2 flex items-center gap-2"
                        >
                          <span className="font-mono text-xs font-bold text-ink-muted">
                            {p.code}
                          </span>
                          <span className="text-ink font-medium">{p.title}</span>
                        </li>
                      ))}
                      {gSlots.map((s) => {
                        const pubOpts = papers.filter(
                          (p) => p.slot_id === s.id && p.published
                        );
                        return (
                          <li
                            key={s.id}
                            className="rounded-xl border border-border bg-bg p-3 space-y-1.5"
                          >
                            <p className="text-xs font-semibold text-primary-text">
                              Paper {s.paper_number} · {s.label} (pick one)
                            </p>
                            {pubOpts.length === 0 ? (
                              <p className="text-xs text-ink-muted">
                                No published options yet.
                              </p>
                            ) : (
                              <ul className="space-y-1 pl-2">
                                {pubOpts.map((o) => (
                                  <li key={o.id} className="text-xs text-ink">
                                    <strong>{o.code}</strong> — {o.title}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
