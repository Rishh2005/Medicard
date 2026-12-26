/**
 * Deterministic anti-hallucination guard for MediCard AI responses.
 * Blocks fabricated placeholder hospital names, fake phone numbers, and
 * unverified hospital distance tables whenever a response is NOT sourced
 * from live OpenStreetMap lookup data.
 */

const FAKE_HOSPITAL_PATTERNS: RegExp[] = [
  /\bcity\s+general\s+hospital\b/i,
  /\bgreen\s+valley\s+clinic\b/i,
  /\bst\.?\s*mary['’]?s\s+medical\s+center\b/i,
  /\bhope\s+care\s+hospital\b/i,
  /\bsunrise\s+(?:health\s+clinic|hospital|blvd)\b/i,
  /\b12,?\s*main\s+street,?\s*downtown\b/i,
  /\b45,?\s*green\s+avenue\b/i,
  /\b101,?\s*hope\s+lane\b/i,
];

const FAKE_PHONE_RE =
  /(?:\+?91[-.\s\u2011]?)?987[-.\s\u2011]?654[-.\s\u2011]?32\d{2}|\b123[-.\s]456[-.\s]7890\b|\b555[-.\s]01\d{2}\b/g;

const HOSPITAL_TABLE_RE = /\|\s*#?\s*\|\s*hospital\s*\|\s*distance\s*\|/i;

export function sanitizeMedicalOutput(
  text: string,
  verifiedGeoBacked = false
): { text: string; sanitized: boolean; reason: string | null } {
  if (verifiedGeoBacked || !text) {
    return { text, sanitized: false, reason: null };
  }

  let hits = 0;
  for (const pat of FAKE_HOSPITAL_PATTERNS) {
    if (pat.test(text)) hits += 1;
  }

  const hasFakePhone = FAKE_PHONE_RE.test(text);
  FAKE_PHONE_RE.lastIndex = 0;
  const hasUnverifiedTable = HOSPITAL_TABLE_RE.test(text);

  if (hits >= 2 || hasUnverifiedTable || (hits >= 1 && hasFakePhone)) {
    return {
      text: "To keep your information accurate and safe, I never invent hospital names, distances, addresses, or phone numbers. Please open **Find Hospitals** (/care-network) and write your city, area, or pincode—or tap **GPS**—to see real verified hospitals directly on the map.",
      sanitized: true,
      reason: "blocked_unverified_facilities",
    };
  }

  if (hasFakePhone) {
    return {
      text: text.replace(FAKE_PHONE_RE, "[unverified phone removed]"),
      sanitized: true,
      reason: "scrubbed_placeholder_phone",
    };
  }

  return { text, sanitized: false, reason: null };
}
