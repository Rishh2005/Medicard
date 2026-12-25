import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { cookies, headers } from "next/headers";
import { supabaseAnonKey, supabaseCookieOptions, supabaseUrl } from "./env";
import { supabaseNoStoreFetch } from "./fetch";

export function createSupabaseServerClient(): SupabaseClient {
  const url = supabaseUrl();
  const key = supabaseAnonKey();
  if (!url || !key) {
    throw new Error("Supabase is not configured for this environment.");
  }
  const cookieStore = cookies();
  return createServerClient(url, key, {
    cookieOptions: supabaseCookieOptions(headers().get("host")),
    global: { fetch: supabaseNoStoreFetch },
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Route handlers and server actions can write cookies; server components cannot.
        }
      },
    },
  });
}

/** Returns the verified Supabase auth user for the current request, if any. */
export async function getSupabaseUser(): Promise<{ supabase: SupabaseClient; user: User | null }> {
  const supabase = createSupabaseServerClient();
  try {
    const { data, error } = await supabase.auth.getUser();
    return { supabase, user: error ? null : data.user };
  } catch {
    return { supabase, user: null };
  }
}
