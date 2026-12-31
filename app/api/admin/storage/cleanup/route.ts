import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/adminServer";

function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    const originUrl = new URL(origin);
    const requestHost =
      request.headers.get("x-forwarded-host") ??
      request.headers.get("host") ??
      request.nextUrl.host;
    return originUrl.host === requestHost;
  } catch {
    return false;
  }
}

/**
 * Admin-only cleanup of unlinked (orphan) PDFs older than 24h in `submission-files`.
 * Protected by same-origin check, Auth session, profile role check, AND DB RPC guard.
 */
export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin requests are not allowed." }, { status: 403 });
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authErr,
  } = await supabase.auth.getUser();

  if (authErr || !user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_blocked")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || profile.role !== "admin" || profile.is_blocked) {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  // Query orphans via admin's own session (enforced by private.is_admin() inside Postgres).
  const { data: orphans, error: listErr } = await supabase.rpc(
    "admin_list_orphan_submission_files",
    { p_older_than_hours: 24 }
  );

  if (listErr) {
    return NextResponse.json({ error: listErr.message }, { status: 500 });
  }

  const paths = (orphans ?? []).map((o) => o.name).filter(Boolean);
  if (paths.length === 0) {
    return NextResponse.json({ ok: true, deleted: 0 });
  }

  try {
    const admin = createAdminClient();
    const { error: removeErr } = await admin.storage
      .from("submission-files")
      .remove(paths);

    if (removeErr) {
      return NextResponse.json({ error: removeErr.message }, { status: 500 });
    }

    await supabase.rpc("admin_log_cleanup", {
      p_deleted_count: paths.length,
      p_note: "Orphan PDFs older than 24h",
    });

    return NextResponse.json({ ok: true, deleted: paths.length });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Cleanup failed on server.",
      },
      { status: 500 }
    );
  }
}
