/**
 * Returns the original URL string only if it uses an explicit http:// or https:// scheme.
 * Blocks javascript:, data:, vbscript:, and malformed URLs before rendering dynamic links.
 */
export function safeExternalUrl(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}
