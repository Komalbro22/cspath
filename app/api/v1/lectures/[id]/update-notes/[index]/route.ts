import { NextResponse, type NextRequest } from "next/server";
import { authenticateApiRequest } from "@/lib/api/auth";
import { apiError, logApiAudit, revalidateContentCaches } from "@/lib/api/helpers";
import { parseStoredUpdateNotes } from "@/lib/lectureNotes";
import type { Json } from "@/lib/supabase/types";
import { isUuid } from "@/lib/validation";

type RouteCtx = { params: Promise<{ id: string; index: string }> };

/**
 * DELETE /api/v1/lectures/:id/update-notes/:index
 * Removes one update note by its 0-based index.
 * Scope: `lectures:update_notes` (or `admin:*`).
 */
export async function DELETE(request: NextRequest, { params }: RouteCtx) {
  const { id, index: rawIndex } = await params;
  if (!isUuid(id)) {
    return apiError(422, "validation_error", "Invalid lecture UUID.", {
      id: "Must be a valid UUID.",
    });
  }

  if (!/^\d+$/.test(rawIndex)) {
    return apiError(422, "validation_error", "Invalid note index.", {
      index: "Must be a non-negative integer (0-based).",
    });
  }
  const idx = Number.parseInt(rawIndex, 10);

  const auth = await authenticateApiRequest(request, "lectures:update_notes");
  if (!auth.ok) return auth.response;

  const { data: existing, error: fetchErr } = await auth.admin
    .from("lectures")
    .select("id, chapter_id, title, update_notes")
    .eq("id", id)
    .maybeSingle();

  if (fetchErr) return apiError(500, "db_error", fetchErr.message);
  if (!existing) return apiError(404, "not_found", "Lecture not found.");

  const currentNotes = parseStoredUpdateNotes(existing.update_notes);
  if (idx < 0 || idx >= currentNotes.length) {
    return apiError(404, "not_found", `Update note at index ${idx} not found.`);
  }

  const removed = currentNotes[idx];
  const nextNotes = currentNotes.filter((_, i) => i !== idx);

  const { data: updated, error: updErr } = await auth.admin
    .from("lectures")
    .update({ update_notes: nextNotes as unknown as Json })
    .eq("id", id)
    .select("*")
    .single();

  if (updErr) return apiError(500, "db_error", updErr.message);

  revalidateContentCaches(existing.chapter_id);
  await logApiAudit(
    auth.admin,
    auth.key,
    "api.lectures.update_note_remove",
    "lecture",
    id,
    `Removed update note #${idx} from "${existing.title}"`,
    { removed_index: idx, removed_note: removed } as unknown as Json,
    {
      request,
      auditAction: "update",
      resourceTitle: existing.title,
      changes: {
        update_notes: {
          old_count: currentNotes.length,
          new_count: nextNotes.length,
          removed_index: idx,
          removed,
        },
      },
    }
  );

  return NextResponse.json({
    resource: "lectures",
    item: updated,
    removed_index: idx,
  });
}
