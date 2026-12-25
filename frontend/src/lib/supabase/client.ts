"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { hasSupabaseConfig, supabaseAnonKey, supabaseCookieOptions, supabaseUrl } from "./env";

let browserClient: SupabaseClient | null = null;

export function getSupabaseBrowserClient(): SupabaseClient {
  if (browserClient) return browserClient;
  const url = supabaseUrl();
  const key = supabaseAnonKey();
  if (!url || !key) {
    throw new Error("Supabase is not configured for this environment.");
  }
  browserClient = createBrowserClient(url, key, {
    cookieOptions: supabaseCookieOptions(window.location.hostname),
  });
  return browserClient;
}

export { hasSupabaseConfig };
