import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { getSupabaseEnv } from "./config";
import type { Database } from "./types";

/**
 * Cookie-free anonymous Supabase client for caching ONLY publicly published data.
 * RLS enforces `published = true` and `hidden_by_report = false` for all reads.
 * NEVER use this client for user profiles, submissions, reports, or admin drafts.
 */
export function createPublicClient() {
  const { url, key } = getSupabaseEnv();
  return createSupabaseClient<Database>(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
