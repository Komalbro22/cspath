"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { AdminActionForm } from "@/components/AdminActionForm";
import {
  ConfirmDeleteButton,
  MoveOrderButton,
  PublishSwitch,
} from "@/components/admin/AdminPrimitives";
import { AdminSearchInput } from "@/components/admin/BulkChapterHelper";
import {
  deleteChapterAction,
  swapOrderAction,
  toggleChapterPublishedAction,
  updateChapterAction,
} from "@/lib/supabase/adminActions";
import type { ChapterRow } from "@/lib/supabase/types";

export function ChaptersTableClient({
  paperId,
  chapters,
  lectureCounts,
  noteCounts,
}: {
  paperId: string;
  chapters: ChapterRow[];
  lectureCounts: Record<string, number>;
  noteCounts: Record<string, number>;
}) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const filtered = chapters.filter(
    (c) => !q || c.title.toLowerCase().includes(q) || c.slug.toLowerCase().includes(q)
  );

  const totalHours = chapters.reduce((sum, c) => sum + Number(c.effort_hours), 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs font-semibold text-ink-muted tabular-nums">
          {chapters.length} chapters · {Math.round(totalHours * 10) / 10} total effort hrs
        </p>
        <AdminSearchInput
          value={query}
          onChange={setQuery}
          placeholder="Search chapters..."
        />
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-3xl border border-border bg-surface p-8 text-center space-y-1">
          <p className="text-base font-bold text-ink">
            {chapters.length === 0 ? "No chapters yet" : "No matching chapters"}
          </p>
          <p className="text-sm text-ink-muted">
            {chapters.length === 0
              ? "Add chapters individually or paste one title per line in Bulk add above."
              : "Try another search term."}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-3xl border border-border bg-surface">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="border-b border-border bg-surface-muted/60 text-xs font-semibold uppercase tracking-wider text-ink-muted">
              <tr>
                <th className="px-4 py-3">#</th>
                <th className="px-4 py-3">Chapter</th>
                <th className="px-4 py-3">Effort hrs</th>
                <th className="px-4 py-3">Weightage</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((ch) => {
                const idx = chapters.findIndex((c) => c.id === ch.id);
                const prev = idx > 0 ? chapters[idx - 1] : null;
                const next = idx < chapters.length - 1 ? chapters[idx + 1] : null;
                const lecCount = lectureCounts[ch.id] ?? 0;
                const noteCount = noteCounts[ch.id] ?? 0;

                return (
                  <tr key={ch.id} className="align-top">
                    <td className="px-4 py-3 font-mono text-xs text-ink-muted tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="px-4 py-3 space-y-2">
                      <div>
                        <p className="font-semibold text-ink">{ch.title}</p>
                        <p className="text-xs text-ink-muted tabular-nums">
                          {lecCount} lectures · {noteCount} notes
                        </p>
                      </div>
                      <details className="rounded-lg border border-border bg-bg p-2.5">
                        <summary className="cursor-pointer text-xs font-semibold text-ink-muted">
                          Edit
                        </summary>
                        <div className="pt-2">
                          <AdminActionForm
                            key={ch.updated_at}
                            action={updateChapterAction}
                            submitLabel="Save"
                          >
                            <input type="hidden" name="id" value={ch.id} />
                            <input type="hidden" name="paper_id" value={paperId} />
                            <div className="grid gap-2 sm:grid-cols-2">
                              <input
                                name="title"
                                defaultValue={ch.title}
                                required
                                className="h-9 rounded-lg border border-border-strong bg-surface px-2.5 text-xs text-ink"
                              />
                              <input
                                name="slug"
                                defaultValue={ch.slug}
                                required
                                className="h-9 rounded-lg border border-border-strong bg-surface px-2.5 text-xs text-ink"
                              />
                              <input
                                name="effort_hours"
                                type="number"
                                step="0.5"
                                min="0.5"
                                max="200"
                                defaultValue={Number(ch.effort_hours)}
                                required
                                className="h-9 rounded-lg border border-border-strong bg-surface px-2.5 text-xs text-ink"
                              />
                              <input
                                name="weightage"
                                type="number"
                                step="1"
                                min="0"
                                max="100"
                                defaultValue={ch.weightage}
                                required
                                className="h-9 rounded-lg border border-border-strong bg-surface px-2.5 text-xs text-ink"
                              />
                            </div>
                          </AdminActionForm>
                        </div>
                      </details>
                    </td>
                    <td className="px-4 py-3 font-medium tabular-nums text-ink">
                      {Number(ch.effort_hours)}
                    </td>
                    <td className="px-4 py-3 font-medium tabular-nums text-ink">
                      {ch.weightage}%
                    </td>
                    <td className="px-4 py-3">
                      <PublishSwitch
                        published={ch.published}
                        label={`Toggle publish for ${ch.title}`}
                        onToggle={(val) =>
                          toggleChapterPublishedAction(ch.id, paperId, val)
                        }
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        <MoveOrderButton
                          direction="up"
                          disabled={!prev}
                          label={`Move ${ch.title} up`}
                          onMove={() =>
                            swapOrderAction("chapters", ch.id, prev!.id, [
                              `/admin/papers/${paperId}`,
                            ])
                          }
                        />
                        <MoveOrderButton
                          direction="down"
                          disabled={!next}
                          label={`Move ${ch.title} down`}
                          onMove={() =>
                            swapOrderAction("chapters", ch.id, next!.id, [
                              `/admin/papers/${paperId}`,
                            ])
                          }
                        />
                        <Link
                          href={`/admin/chapters/${ch.id}`}
                          className="inline-flex h-8 items-center gap-1 rounded-lg bg-primary px-2.5 text-xs font-semibold text-white hover:bg-primary-hover"
                        >
                          Content
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                        <ConfirmDeleteButton
                          itemName={ch.title}
                          cascadeWarning={`Deleting this chapter also permanently deletes ${lecCount} lecture(s) and ${noteCount} note link(s) inside it.`}
                          onConfirm={() => deleteChapterAction(ch.id, paperId)}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
