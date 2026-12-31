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

export async function POST(request: NextRequest) {
  // 1. Strict same-origin check to block CSRF.
  if (!isSameOrigin(request)) {
    return NextResponse.json(
      { error: "Cross-origin requests are not allowed." },
      { status: 403 }
    );
  }

  // 2. Authenticate caller via verified Auth server session (never trust user_id from client).
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 }
    );
  }

  // 3. Block admin accounts from self-deleting.
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError || !profile) {
    return NextResponse.json(
      { error: "Could not verify account role." },
      { status: 403 }
    );
  }

  if (profile.role === "admin") {
    return NextResponse.json(
      { error: "Admin accounts cannot be self-deleted." },
      { status: 403 }
    );
  }

  // 4. Require explicit confirmation token in JSON body.
  let confirm = "";
  try {
    const body = (await request.json()) as { confirm?: string };
    confirm = typeof body.confirm === "string" ? body.confirm.trim() : "";
  } catch {
    return NextResponse.json(
      { error: "Invalid request body." },
      { status: 400 }
    );
  }

  if (confirm !== "DELETE") {
    return NextResponse.json(
      { error: 'Please type "DELETE" to confirm account deletion.' },
      { status: 400 }
    );
  }

  // 5. Remove any files owned by this user in the private submission-files bucket,
  //    then delete the account server-side via secret key (cascades profiles & student
  //    selections; admin_logs are preserved with admin_id set to NULL + snapshot label).
  try {
    const admin = createAdminClient();

    // Clean up all pages of stored files under {user.id}/ if the bucket exists.
    const bucket = admin.storage.from("submission-files");
    const pageSize = 100;
    while (true) {
      const { data: files, error: listErr } = await bucket.list(user.id, {
        limit: pageSize,
      });
      // Gracefully skip if the bucket hasn't been created yet (pre-Part 2).
      if (listErr || !files || files.length === 0) break;

      const paths = files
        .filter((f) => f.name && f.id)
        .map((f) => `${user.id}/${f.name}`);
      if (paths.length === 0) break;

      const { error: removeErr } = await bucket.remove(paths);
      if (removeErr) {
        return NextResponse.json(
          { error: `Could not remove stored files: ${removeErr.message}` },
          { status: 500 }
        );
      }
      if (files.length < pageSize) break;
    }

    const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
    if (deleteError) {
      return NextResponse.json(
        { error: deleteError.message },
        { status: 500 }
      );
    }
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Account deletion failed on the server.",
      },
      { status: 500 }
    );
  }

  // 6. Clear session cookies.
  await supabase.auth.signOut();

  return NextResponse.json({ ok: true });
}
