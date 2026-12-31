"use client";

import { useState } from "react";
import { AdminActionForm } from "@/components/AdminActionForm";
import type { ActionResult } from "@/lib/supabase/adminActions";
import type { ElectiveSlotRow, PaperRow } from "@/lib/supabase/types";

export function PaperForm({
  courseId,
  hasGroups = true,
  slots,
  action,
  submitLabel,
  existingPaper,
  resetOnSuccess = false,
}: {
  courseId: string;
  hasGroups?: boolean;
  slots: ElectiveSlotRow[];
  action: (formData: FormData) => Promise<ActionResult>;
  submitLabel: string;
  existingPaper?: PaperRow;
  resetOnSuccess?: boolean;
}) {
  const [paperType, setPaperType] = useState<"compulsory" | "elective">(
    existingPaper?.paper_type ?? "compulsory"
  );
  const [groupNumber, setGroupNumber] = useState<number>(
    existingPaper?.group_number ?? 1
  );
  const [paperNumber, setPaperNumber] = useState<number>(
    existingPaper?.paper_number ?? 1
  );
  const [slotId, setSlotId] = useState<string>(
    existingPaper?.slot_id ?? slots[0]?.id ?? ""
  );
  const [optionNumber, setOptionNumber] = useState<number>(
    existingPaper?.option_number ?? 1
  );
  const [title, setTitle] = useState<string>(existingPaper?.title ?? "");

  const selectedSlot = slots.find((s) => s.id === slotId);

  // Live code preview matching DB trigger (no "P" prefix: 1, 2, 3, 5, 6 and 4.1, 4.2, 7.1...)
  const previewCode =
    paperType === "elective"
      ? selectedSlot
        ? `${selectedSlot.paper_number}.${optionNumber || 1}`
        : "—"
      : `${paperNumber || 1}`;

  return (
    <AdminActionForm
      action={action}
      submitLabel={submitLabel}
      resetOnSuccess={resetOnSuccess}
      onSuccess={() => {
        if (resetOnSuccess) {
          setTitle("");
        }
      }}
    >
      <input type="hidden" name="course_id" value={courseId} />
      {existingPaper && <input type="hidden" name="id" value={existingPaper.id} />}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1">
          <label className="block text-xs font-semibold text-ink-muted">
            Type
          </label>
          <select
            name="paper_type"
            value={paperType}
            onChange={(e) =>
              setPaperType(e.target.value === "elective" ? "elective" : "compulsory")
            }
            className="h-10 w-full rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink"
          >
            <option value="compulsory">Compulsory</option>
            <option value="elective" disabled={slots.length === 0}>
              Elective option {slots.length === 0 ? "(create slot first)" : ""}
            </option>
          </select>
        </div>

        {paperType === "compulsory" ? (
          <>
            {hasGroups ? (
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-ink-muted">
                  Group
                </label>
                <select
                  name="group_number"
                  value={groupNumber}
                  onChange={(e) => setGroupNumber(Number(e.target.value))}
                  className="h-10 w-full rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink"
                >
                  <option value={1}>Group 1</option>
                  <option value={2}>Group 2</option>
                </select>
              </div>
            ) : (
              <input type="hidden" name="group_number" value={existingPaper?.group_number ?? 1} />
            )}
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-ink-muted">
                Paper number
              </label>
              <input
                name="paper_number"
                type="number"
                min={1}
                max={20}
                required
                value={paperNumber}
                onChange={(e) => setPaperNumber(Number(e.target.value))}
                className="h-10 w-full rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink tabular-nums"
              />
            </div>
          </>
        ) : (
          <>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-ink-muted">
                Elective slot (sets group &amp; paper #)
              </label>
              <select
                name="slot_id"
                required
                value={slotId}
                onChange={(e) => setSlotId(e.target.value)}
                className="h-10 w-full rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink"
              >
                {slots.map((slot) => (
                  <option key={slot.id} value={slot.id}>
                    {hasGroups ? `Group ${slot.group_number} · ` : ""}Paper {slot.paper_number} ({slot.label})
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-ink-muted">
                Option number
              </label>
              <input
                name="option_number"
                type="number"
                min={1}
                max={30}
                required
                value={optionNumber}
                onChange={(e) => setOptionNumber(Number(e.target.value))}
                className="h-10 w-full rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink tabular-nums"
              />
            </div>
          </>
        )}

        <div className="space-y-1">
          <span className="block text-xs font-semibold text-ink-muted">
            Generated code preview
          </span>
          <div className="flex h-10 items-center rounded-xl border border-border bg-surface-muted px-3 font-mono text-sm font-bold text-primary-text tabular-nums">
            {previewCode}
            {hasGroups && paperType === "elective" && selectedSlot && (
              <span className="ml-2 font-sans text-xs font-medium text-ink-muted">
                (Group {selectedSlot.group_number})
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1 sm:col-span-2">
          <label className="block text-xs font-semibold text-ink-muted">
            Official paper title
          </label>
          <input
            name="title"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Enter official title from ICSI website"
            className="h-10 w-full rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink"
          />
        </div>
        <div className="space-y-1">
          <label className="block text-xs font-semibold text-ink-muted">
            Slug (auto if blank)
          </label>
          <input
            name="slug"
            defaultValue={existingPaper?.slug ?? ""}
            placeholder="auto-generated"
            className="h-10 w-full rounded-xl border border-border-strong bg-bg px-3 text-sm text-ink"
          />
        </div>
      </div>

      {!existingPaper && (
        <label className="inline-flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" name="published" className="h-4 w-4 accent-primary" />
          Publish immediately
        </label>
      )}
    </AdminActionForm>
  );
}
