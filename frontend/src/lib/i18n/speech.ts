/**
 * Shared speech locale map, Indic script detection, smart TTS voice selection,
 * and sentence chunking for all 27 MediCard languages (English + 22 scheduled
 * Indian languages + 4 global languages).
 */

export const SPEECH_LANG_MAP: Record<string, string> = {
  en: "en-IN",
  hi: "hi-IN",
  bn: "bn-IN",
  te: "te-IN",
  mr: "mr-IN",
  ta: "ta-IN",
  ur: "ur-IN",
  gu: "gu-IN",
  kn: "kn-IN",
  ml: "ml-IN",
  pa: "pa-IN",
  or: "or-IN",
  as: "as-IN",
  mai: "mai-IN",
  sat: "sat-IN",
  ks: "ks-IN",
  ne: "ne-NP",
  kok: "kok-IN",
  sd: "sd-IN",
  doi: "doi-IN",
  mni: "mni-IN",
  brx: "brx-IN",
  sa: "sa-IN",
  es: "es-ES",
  fr: "fr-FR",
  de: "de-DE",
  ja: "ja-JP",
};

/**
 * Browser SpeechSynthesis engines rarely bundle separate voices for all 22
 * scheduled Indian languages. Fall back to the closest phonetically compatible
 * regional Indian voice before falling back to Indian English.
 */
export const VOICE_FALLBACK_ORDER: Record<string, string[]> = {
  hi: ["hi-IN", "hi", "en-IN"],
  bn: ["bn-IN", "bn-BD", "bn", "hi-IN", "en-IN"],
  te: ["te-IN", "te", "hi-IN", "en-IN"],
  mr: ["mr-IN", "mr", "hi-IN", "en-IN"],
  ta: ["ta-IN", "ta-SG", "ta-LK", "ta", "en-IN"],
  ur: ["ur-IN", "ur-PK", "ur", "hi-IN", "en-IN"],
  gu: ["gu-IN", "gu", "hi-IN", "en-IN"],
  kn: ["kn-IN", "kn", "hi-IN", "en-IN"],
  ml: ["ml-IN", "ml", "en-IN"],
  pa: ["pa-IN", "pa-Guru-IN", "pa", "hi-IN", "en-IN"],
  or: ["or-IN", "or", "bn-IN", "hi-IN", "en-IN"],
  as: ["as-IN", "as", "bn-IN", "hi-IN", "en-IN"],
  mai: ["mai-IN", "mai", "hi-IN", "en-IN"],
  sat: ["sat-IN", "sat", "bn-IN", "hi-IN", "en-IN"],
  ks: ["ks-IN", "ks", "ur-IN", "ur-PK", "hi-IN", "en-IN"],
  ne: ["ne-NP", "ne-IN", "ne", "hi-IN", "en-IN"],
  kok: ["kok-IN", "kok", "mr-IN", "hi-IN", "en-IN"],
  sd: ["sd-IN", "sd-PK", "sd", "ur-IN", "hi-IN", "en-IN"],
  doi: ["doi-IN", "doi", "hi-IN", "pa-IN", "en-IN"],
  mni: ["mni-IN", "mni", "bn-IN", "hi-IN", "en-IN"],
  brx: ["brx-IN", "brx", "hi-IN", "as-IN", "bn-IN", "en-IN"],
  sa: ["sa-IN", "sa", "hi-IN", "en-IN"],
  en: ["en-IN", "en-US", "en-GB", "en"],
  es: ["es-ES", "es-US", "es-MX", "es"],
  fr: ["fr-FR", "fr-CA", "fr"],
  de: ["de-DE", "de-AT", "de"],
  ja: ["ja-JP", "ja"],
};

export const ALL_SUPPORTED_LANG_CODES = Object.keys(SPEECH_LANG_MAP);

/**
 * Languages whose STT recognition typically falls back to hi-IN, mr-IN, bn-IN,
 * or ur-IN in Chromium/Safari Web Speech APIs when the minority locale is missing.
 */
export const STT_LOCALE_OVERRIDES: Record<string, string> = {
  mai: "hi-IN",
  doi: "hi-IN",
  brx: "hi-IN",
  sa: "hi-IN",
  kok: "mr-IN",
  sat: "bn-IN",
  mni: "bn-IN",
  ks: "ur-IN",
  sd: "ur-IN",
};

export function normalizeLangCode(langCode: string | null | undefined): string {
  const raw = (langCode || "en").trim().toLowerCase();
  if (!raw) return "en";
  if (SPEECH_LANG_MAP[raw]) return raw;
  const base = raw.split(/[-_]/)[0];
  return SPEECH_LANG_MAP[base] ? base : "en";
}

export function toSpeechLocale(langCode: string | null | undefined): string {
  const code = normalizeLangCode(langCode);
  return SPEECH_LANG_MAP[code] || "en-IN";
}

export function toRecognitionLocale(langCode: string | null | undefined): string {
  const code = normalizeLangCode(langCode);
  return STT_LOCALE_OVERRIDES[code] || SPEECH_LANG_MAP[code] || "en-IN";
}

/**
 * Detects the dominant non-Latin script in a text string so TTS speaks replies
 * in the matching Indian (or global) voice even when the UI stays in English.
 */
export function detectScriptLanguage(
  text: string | null | undefined,
  preferredLang?: string | null
): string | null {
  if (!text) return null;
  const preferred = preferredLang ? normalizeLangCode(preferredLang) : null;

  const counts: Array<[string, number]> = [
    ["deva", (text.match(/[\u0900-\u097F]/g) || []).length],
    ["beng", (text.match(/[\u0980-\u09FF]/g) || []).length],
    ["guru", (text.match(/[\u0A00-\u0A7F]/g) || []).length],
    ["gujr", (text.match(/[\u0A80-\u0AFF]/g) || []).length],
    ["orya", (text.match(/[\u0B00-\u0B7F]/g) || []).length],
    ["taml", (text.match(/[\u0B80-\u0BFF]/g) || []).length],
    ["telu", (text.match(/[\u0C00-\u0C7F]/g) || []).length],
    ["knda", (text.match(/[\u0C80-\u0CFF]/g) || []).length],
    ["mlym", (text.match(/[\u0D00-\u0D7F]/g) || []).length],
    ["olck", (text.match(/[\u1C50-\u1C7F]/g) || []).length],
    ["mtei", (text.match(/[\uABC0-\uABFF]/g) || []).length],
    ["arab", (text.match(/[\u0600-\u06FF\u0750-\u077F]/g) || []).length],
    ["jpan", (text.match(/[\u3040-\u30FF\u4E00-\u9FFF]/g) || []).length],
  ];

  counts.sort((a, b) => b[1] - a[1]);
  const [script, count] = counts[0];
  if (!count || count < 2) return null;

  switch (script) {
    case "deva":
      if (preferred && ["hi", "mr", "ne", "mai", "kok", "doi", "brx", "sa"].includes(preferred)) {
        return preferred;
      }
      if (/ळ/.test(text) || /\b(आहे|नाही|माझे|तुमचे|रुग्णालय|डॉक्टर)\b/.test(text)) {
        return "mr";
      }
      return "hi";
    case "beng":
      if (preferred && ["bn", "as", "mni"].includes(preferred)) {
        return preferred;
      }
      if (/[ৰৱ]/.test(text)) return "as";
      return "bn";
    case "guru":
      return "pa";
    case "gujr":
      return "gu";
    case "orya":
      return "or";
    case "taml":
      return "ta";
    case "telu":
      return "te";
    case "knda":
      return "kn";
    case "mlym":
      return "ml";
    case "olck":
      return "sat";
    case "mtei":
      return "mni";
    case "arab":
      if (preferred && ["ur", "ks", "sd"].includes(preferred)) {
        return preferred;
      }
      return "ur";
    case "jpan":
      return "ja";
    default:
      return null;
  }
}

export function resolveEffectiveSpeakLang(
  langCode: string | null | undefined,
  textHint?: string | null
): string {
  const normalized = normalizeLangCode(langCode);
  const detected = detectScriptLanguage(textHint, normalized);
  return detected || normalized;
}

/**
 * Selects the best installed SpeechSynthesisVoice for a language code,
 * respecting detected Indic script and falling back to compatible regional voices.
 */
export function pickBestVoice(
  langCode: string | null | undefined,
  textHint?: string | null
): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const effectiveCode = resolveEffectiveSpeakLang(langCode, textHint);
  const fallbackList = VOICE_FALLBACK_ORDER[effectiveCode] || [
    toSpeechLocale(effectiveCode),
    effectiveCode,
    "en-IN",
    "en",
  ];

  const scoreVoice = (v: SpeechSynthesisVoice, target: string): number => {
    const vl = v.lang.toLowerCase().replace("_", "-");
    const tl = target.toLowerCase().replace("_", "-");
    const name = v.name.toLowerCase();
    let score = 0;

    if (vl === tl) score += 100;
    else if (vl.startsWith(tl + "-") || tl.startsWith(vl + "-")) score += 80;
    else if (vl.split("-")[0] === tl.split("-")[0]) score += 60;
    else return 0;

    if (/google|microsoft|neural|natural|premium|enhanced|samantha|lekha|veena|rishi|heera|kalpana|swara|madhur|neerja|prabhat/.test(name)) {
      score += 20;
    }
    if (!v.localService) score += 5;
    return score;
  };

  for (const target of fallbackList) {
    let best: SpeechSynthesisVoice | null = null;
    let bestScore = 0;
    for (const v of voices) {
      const s = scoreVoice(v, target);
      if (s > bestScore) {
        bestScore = s;
        best = v;
      }
    }
    if (best) return best;
  }

  return voices.find((v) => v.default) || voices[0] || null;
}

/**
 * Splits spoken text into natural chunks across English, Devanagari danda (।),
 * Arabic question mark (؟), and CJK full stops (。).
 */
export function splitSpeechChunks(text: string, maxLen = 190): string[] {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxLen) return [cleaned];

  const sentences = cleaned.match(/[^.!?।॥؟。]+[.!?।॥؟。]*\s*/g) || [cleaned];
  const chunks: string[] = [];
  let current = "";

  for (const rawSentence of sentences) {
    const sentence = rawSentence.trim();
    if (!sentence) continue;
    if ((current + " " + sentence).trim().length <= maxLen) {
      current = (current + " " + sentence).trim();
    } else {
      if (current) chunks.push(current);
      if (sentence.length <= maxLen) {
        current = sentence;
      } else {
        const words = sentence.split(" ");
        let buf = "";
        for (const word of words) {
          if ((buf + " " + word).trim().length <= maxLen) {
            buf = (buf + " " + word).trim();
          } else {
            if (buf) chunks.push(buf);
            buf = word;
          }
        }
        current = buf;
      }
    }
  }
  if (current) chunks.push(current);
  return chunks;
}
