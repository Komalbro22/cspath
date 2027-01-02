import { type NextRequest } from "next/server";
import { authenticateApiRequest } from "@/lib/api/auth";
import {
  apiError,
  logApiAudit,
  parseJsonBody,
  revalidateContentCaches,
  runWithIdempotency,
} from "@/lib/api/helpers";
import {
  MAX_UPDATE_NOTES,
  parseStoredUpdateNotes,
  validateSingleUpdateNote,
} from "@/lib/lectureNotes";
import type { Json } from "@/lib/supabase/types";
import { isUuid } from "@/lib/validation";

type RouteCtx = { params: Promise<{ id: string }> };

/**
 * POST /api/v1/lectures/:id/update-notes
 * Appends a single update note object without overwriting existing human notes.
 * Scope: `lectures:update_notes` (or `admin:*`).
 */
export async function POST(request: NextRequest, { params }: RouteCtx) {
  const { id } = await params;
  if (!isUuid(id)) {
    return apiError(422, "validation_error", "Invalid lecture UUID.", {
      id: "Must be a valid UUID.",
    });
  }

  const auth = await authenticateApiRequest(request, "lectures:update_notes");
  if (!auth.ok) return auth.response;

  const parsed = await parseJsonBody(request);
  if (!parsed.ok) return parsed.response;

  const validated = validateSingleUpdateNote(parsed.body);
  if (!validated.ok) {
    return apiError(422, "validation_error", "Validation failed.", validated.errors);
  }

  return runWithIdempotency(auth.admin, auth.key, request, parsed.body, async () => {
    const { data: existing, error: fetchErr } = await auth.admin
      .from("lectures")
      .select("id, chapter_id, title, update_notes")
      .eq("id", id)
      .maybeSingle();

    if (fetchErr) {
      return { status: 500, body: { error: { code: "db_error", message: fetchErr.message } } };
    }
    if (!existing) {
      return { status: 404, body: { error: { code: "not_found", message: "Lecture not found." } } };
    }

    const currentNotes = parseStoredUpdateNotes(existing.update_notes);
    if (currentNotes.length >= MAX_UPDATE_NOTES) {
      return {
        status: 422,
        body: {
          error: {
            code: "validation_error",
            message: `Maximum ${MAX_UPDATE_NOTES} update notes allowed per lecture.`,
            fields: { update_notes: `Already at limit (${MAX_UPDATE_NOTES}).` },
          },
        },
      };
    }

    const nextNotes = [...currentNotes, validated.note];

    const { data: updated, error: updErr } = await auth.admin
      .from("lectures")
      .update({ update_notes: nextNotes as unknown as Json })
      .eq("id", id)
      .select("*")
      .single();

    if (updErr) {
      return { status: 500, body: { error: { code: "db_error", message: updErr.message } } };
    }

    revalidateContentCaches(existing.chapter_id);
    await logApiAudit(
      auth.admin,
      auth.key,
      "api.lectures.update_note_add",
      "lecture",
      id,
      `Appended ${validated.note.type} update note to "${existing.title}"`,
      { added_note: validated.note } as unknown as Json,
      {
        request,
        auditAction: "update",
        resourceTitle: existing.title,
        changes: {
          update_notes: {
            old_count: currentNotes.length,
            new_count: nextNotes.length,
            added: validated.note,
          },
        },
      }
    );

    return {
      status: 200,
      body: {
        resource: "lectures",
        item: updated,
        added_index: nextNotes.length - 1,
      },
    };
  });
}
