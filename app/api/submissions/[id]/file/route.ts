import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/adminServer";
import { buildSafePdfFilename } from "@/lib/format";
import { isUuid } from "@/lib/validation";

/**
 * Serves PDFs from the private `submission-files` bucket via a short-lived
 * signed URL (60 seconds). Never exposes unpublished, pending, rejected, or
 * copyright-hidden files to non-owners/non-admins.
 *
 * Pass `?download=1` to force Content-Disposition: attachment with a readable,
 * guaranteed non-empty ASCII-safe filename ending in `.pdf`.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: "Invalid submission ID." }, { status: 400 });
  }

  const isDownload = request.nextUrl.searchParams.get("download") === "1";

  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return NextResponse.json(
      { error: "File serving is not configured on the server yet (missing SUPABASE_SECRET_KEY)." },
      { status: 503 }
    );
  }

  // Load submission metadata server-side.
  const { data: sub, error: subErr } = await admin
    .from("submissions")
    .select("id, user_id, chapter_id, kind, title, file_path, original_filename, status")
    .eq("id", id)
    .maybeSingle();

  if (subErr || !sub || sub.kind !== "pdf" || !sub.file_path) {
    return NextResponse.json({ error: "File not found." }, { status: 404 });
  }

  // Check current user (optional for publicly approved files).
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let isAdmin = false;
  if (user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role, is_blocked")
      .eq("id", user.id)
      .maybeSingle();
    isAdmin = Boolean(profile && profile.role === "admin" && !profile.is_blocked);
  }

  const isOwner = Boolean(user && user.id === sub.user_id);

  // If neither admin nor owner, strictly enforce approved status + published hierarchy.
  if (!isAdmin && !isOwner) {
    if (sub.status !== "approved") {
      return NextResponse.json({ error: "File is not publicly available." }, { status: 403 });
    }

    const { data: chapter } = await admin
      .from("chapters")
      .select("paper_id, published")
      .eq("id", sub.chapter_id)
      .maybeSingle();

    if (!chapter?.published) {
      return NextResponse.json({ error: "Chapter is not published." }, { status: 403 });
    }

    const { data: paper } = await admin
      .from("papers")
      .select("course_id, published")
      .eq("id", chapter.paper_id)
      .maybeSingle();

    if (!paper?.published) {
      return NextResponse.json({ error: "Paper is not published." }, { status: 403 });
    }

    const { data: course } = await admin
      .from("courses")
      .select("published")
      .eq("id", paper.course_id)
      .maybeSingle();

    if (!course?.published) {
      return NextResponse.json({ error: "Course is not published." }, { status: 403 });
    }
  }

  const downloadFilename = isDownload
    ? buildSafePdfFilename(sub.title, sub.original_filename, sub.id)
    : undefined;

  const { data: signed, error: signErr } = await admin.storage
    .from("submission-files")
    .createSignedUrl(
      sub.file_path,
      60,
      downloadFilename ? { download: downloadFilename } : undefined
    );

  if (signErr || !signed?.signedUrl) {
    return NextResponse.json(
      { error: signErr?.message ?? "Could not generate file link." },
      { status: 500 }
    );
  }

  const res = NextResponse.redirect(signed.signedUrl, { status: 307 });
  res.headers.set("Cache-Control", "no-store");
  return res;
}
