import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseAnonKey, supabaseCookieOptions, supabaseUrl } from "./env";
import { supabaseNoStoreFetch } from "./fetch";

/** Refreshes the Supabase auth cookies on the routes that use a Supabase session. */
export async function updateSupabaseSession(request: NextRequest) {
  const url = supabaseUrl();
  const key = supabaseAnonKey();
  let response = NextResponse.next({ request });
  if (!url || !key) return response;

  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  const supabase = createServerClient(url, key, {
    cookieOptions: supabaseCookieOptions(host),
    global: { fetch: supabaseNoStoreFetch },
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  await supabase.auth.getUser();
  return response;
}
