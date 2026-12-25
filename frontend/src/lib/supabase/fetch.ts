/**
 * Next.js caches fetch GET/HEAD responses in its data cache, which would hand
 * back stale counts, training samples and auth lookups from the Supabase REST
 * API. Route every server-side Supabase request through this no-store fetch.
 */
export const supabaseNoStoreFetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> =>
  fetch(input, { ...(init ?? {}), cache: "no-store" });
