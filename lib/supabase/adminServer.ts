import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "./types";

/**
 * Server-only Supabase admin client.
 * Reads SUPABASE_SECRET_KEY exclusively from server environment (never NEXT_PUBLIC_).
 * Import ONLY in server-side Route Handlers such as POST /api/account/delete.
 */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;

  if (!url || !secretKey) {
    throw new Error(
      "Account deletion is not configured on the server (missing SUPABASE_SECRET_KEY)."
    );
  }

  return createClient<Database>(url, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
