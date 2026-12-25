import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabaseUrl } from "./env";
import { supabaseNoStoreFetch } from "./fetch";

let adminClient: SupabaseClient | null = null;

export function hasSupabaseAdminConfig(): boolean {
  return Boolean(supabaseUrl() && (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY));
}

/**
 * Service-role client for trusted server work only: seeding, model training,
 * and reading across users. Never import this from a client component.
 */
export function createSupabaseAdminClient(): SupabaseClient {
  if (adminClient) return adminClient;
  const url = supabaseUrl();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    throw new Error("Supabase service credentials are not configured for this environment.");
  }
  adminClient = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: supabaseNoStoreFetch },
  });
  return adminClient;
}
