const GROQ_API_BASE = "https://api.groq.com/openai/v1";

export const GROQ_CHAT_FAST_MODEL = "llama-3.1-8b-instant";
export const GROQ_CHAT_SMART_MODEL = "llama-3.3-70b-versatile";
export const GROQ_WHISPER_MODEL = "whisper-large-v3-turbo";

const LANGUAGE_NAME_MAP: Record<string, string> = {
  en: "English",
  hi: "Hindi",
  bn: "Bengali",
  te: "Telugu",
  mr: "Marathi",
  ta: "Tamil",
  ur: "Urdu",
  gu: "Gujarati",
  kn: "Kannada",
  ml: "Malayalam",
  or: "Odia",
  pa: "Punjabi",
  as: "Assamese",
  mai: "Maithili",
  sat: "Santali",
  ks: "Kashmiri",
  ne: "Nepali",
  kok: "Konkani",
  sd: "Sindhi",
  doi: "Dogri",
  mni: "Manipuri (Meiteilon)",
  brx: "Bodo",
  sa: "Sanskrit",
  es: "Spanish",
  fr: "French",
  de: "German",
  ja: "Japanese",
};

// Whisper accepts standard ISO-639-1 codes; omit unsupported minority codes so auto-detect works cleanly.
const WHISPER_LANG_CODES = new Set([
  "en",
  "hi",
  "bn",
  "te",
  "mr",
  "ta",
  "ur",
  "gu",
  "kn",
  "ml",
  "pa",
  "as",
  "ne",
  "sd",
  "sa",
  "es",
  "fr",
  "de",
  "ja",
]);

export function getLanguageFullName(code: string | undefined): string {
  if (!code) return "English";
  return LANGUAGE_NAME_MAP[code.toLowerCase()] || code;
}

export function getGroqApiKey(): string {
  return (process.env.GROQ_API_KEY || "").trim();
}

export function isGroqConfigured(): boolean {
  return Boolean(getGroqApiKey());
}

export function selectGroqModel(message: string): {
  tier: "easy" | "hard";
  model: typeof GROQ_CHAT_FAST_MODEL | typeof GROQ_CHAT_SMART_MODEL;
  reason: string;
} {
  const normalized = message.trim().toLowerCase();
  const wordCount = normalized.split(/\s+/).filter(Boolean).length;
  const clinicalPatterns = [
    "symptom",
    "pain",
    "chest",
    "breath",
    "fever",
    "medicine",
    "medication",
    "tablet",
    "dose",
    "dosage",
    "blood pressure",
    "sugar",
    "diabetes",
    "allergy",
    "pregnant",
    "child",
    "elderly",
    "heart",
    "stroke",
    "dizziness",
    "infection",
    "report",
    "test result",
    "doctor",
    "hospital",
    "surgery",
    "refund",
    "insurance",
    "emergency",
    "translate",
    "explain",
  ];
  const isClinicalOrDetailed =
    wordCount >= 18 || clinicalPatterns.some((term) => normalized.includes(term));

  if (isClinicalOrDetailed) {
    return {
      tier: "hard",
      model: GROQ_CHAT_SMART_MODEL,
      reason: "Detailed medical or care guidance uses the higher-accuracy model.",
    };
  }
  return {
    tier: "easy",
    model: GROQ_CHAT_FAST_MODEL,
    reason: "Short everyday question uses the fast response model.",
  };
}

export interface GroqMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export async function groqChatCompletion(options: {
  messages: GroqMessage[];
  model?: string;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
}): Promise<{ text: string; model: string }> {
  const apiKey = getGroqApiKey();
  if (!apiKey) {
    throw new Error("GROQ_API_KEY is not configured.");
  }
  const model = options.model || GROQ_CHAT_SMART_MODEL;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 20000);

  try {
    const res = await fetch(`${GROQ_API_BASE}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages: options.messages,
        temperature: options.temperature ?? 0.35,
        max_tokens: options.maxTokens ?? 700,
      }),
      signal: controller.signal,
      cache: "no-store",
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      throw new Error(`Groq chat error (${res.status}): ${errBody.slice(0, 180)}`);
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      model?: string;
    };
    const text = data.choices?.[0]?.message?.content?.trim() || "";
    if (!text) {
      throw new Error("Groq returned an empty response.");
    }
    return { text, model: data.model || model };
  } finally {
    clearTimeout(timeout);
  }
}

export async function groqTranscribeAudio(options: {
  audioBlob: Blob;
  filename: string;
  languageHint?: string;
  timeoutMs?: number;
}): Promise<{ text: string; detectedLanguage: string; model: string }> {
  const apiKey = getGroqApiKey();
  if (!apiKey) {
    throw new Error("GROQ_API_KEY is not configured.");
  }

  const form = new FormData();
  form.append("file", options.audioBlob, options.filename || "speech.webm");
  form.append("model", GROQ_WHISPER_MODEL);
  form.append("response_format", "verbose_json");
  form.append(
    "prompt",
    "Medical conversation, symptoms, medicines, allergies, emergency help, doctor visit."
  );

  const normalizedLang = (options.languageHint || "").trim().toLowerCase();
  if (normalizedLang && normalizedLang !== "auto" && WHISPER_LANG_CODES.has(normalizedLang)) {
    form.append("language", normalizedLang);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 25000);

  try {
    const res = await fetch(`${GROQ_API_BASE}/audio/transcriptions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: form,
      signal: controller.signal,
      cache: "no-store",
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      throw new Error(`Groq speech error (${res.status}): ${errBody.slice(0, 180)}`);
    }

    const data = (await res.json()) as {
      text?: string;
      language?: string;
    };
    return {
      text: (data.text || "").trim(),
      detectedLanguage: (data.language || normalizedLang || "en").toLowerCase(),
      model: GROQ_WHISPER_MODEL,
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function groqTranslateMedicalText(options: {
  text: string;
  sourceLang: string;
  targetLang: string;
}): Promise<{ translatedText: string; phoneticNote: string; model: string }> {
  const sourceName = getLanguageFullName(options.sourceLang);
  const targetName = getLanguageFullName(options.targetLang);

  const systemPrompt = [
    "You are a careful, compassionate healthcare translator.",
    `Translate the speaker's message accurately from ${sourceName} into clear, polite, everyday ${targetName} that a doctor, nurse, pharmacist, or older patient can understand immediately.`,
    "Preserve medicine names, doses, numbers, blood groups, and symptoms faithfully.",
    'Respond ONLY with a valid JSON object using two string keys: "translatedText" and "phoneticNote".',
    '"phoneticNote" should be a short easy-to-read English pronunciation hint if the target script is not Latin, or an empty string otherwise.',
    "Do not add extra advice or markdown code fences.",
  ].join(" ");

  const messages: GroqMessage[] = [
    { role: "system", content: systemPrompt },
    { role: "user", content: options.text.trim().slice(0, 1500) },
  ];

  let result: { text: string; model: string };
  try {
    result = await groqChatCompletion({
      messages,
      model: GROQ_CHAT_SMART_MODEL,
      temperature: 0.2,
      maxTokens: 500,
    });
  } catch {
    result = await groqChatCompletion({
      messages,
      model: GROQ_CHAT_FAST_MODEL,
      temperature: 0.2,
      maxTokens: 500,
    });
  }

  try {
    const cleaned = result.text
      .replace(/^```(?:json)?/i, "")
      .replace(/```$/i, "")
      .trim();
    const parsed = JSON.parse(cleaned) as { translatedText?: string; phoneticNote?: string };
    return {
      translatedText: (parsed.translatedText || result.text).trim(),
      phoneticNote: (parsed.phoneticNote || "").trim(),
      model: result.model,
    };
  } catch {
    return {
      translatedText: result.text.trim(),
      phoneticNote: "",
      model: result.model,
    };
  }
}
