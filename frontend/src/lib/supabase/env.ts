export function supabaseUrl(): string | null {
  return process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || null;
}

export function supabaseAnonKey(): string | null {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    null
  );
}

export function hasSupabaseConfig(): boolean {
  return Boolean(supabaseUrl() && supabaseAnonKey());
}

/**
 * The preview renders inside a cross-site iframe, where same-site cookies are
 * dropped, so non-local hosts need a partitioned-capable SameSite=None cookie.
 */
export function supabaseCookieOptions(host: string | null | undefined) {
  const local = !host || /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
  return local
    ? { path: "/", sameSite: "lax" as const, secure: false }
    : { path: "/", sameSite: "none" as const, secure: true };
}
