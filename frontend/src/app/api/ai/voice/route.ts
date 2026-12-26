import { NextRequest, NextResponse } from "next/server";
import {
  getLanguageFullName,
  groqTranscribeAudio,
  groqTranslateMedicalText,
  isGroqConfigured,
} from "@/lib/server/groq";
import { callPythonFormData, callPythonJson } from "@/lib/server/pythonBridge";
import { lookupOfflinePhrase } from "@/lib/server/voiceAgent";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// Lightweight per-IP rate limit to protect speech & translation quotas
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(req: NextRequest): boolean {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    "local";
  const now = Date.now();
  const bucket = rateBuckets.get(ip);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (bucket.count >= 40) return false;
  bucket.count += 1;
  return true;
}

const MAX_AUDIO_BYTES = 10 * 1024 * 1024; // 10 MB

export async function POST(request: NextRequest) {
  if (!checkRateLimit(request)) {
    return NextResponse.json(
      { error: "Too many translation requests. Please wait a moment and try again." },
      { status: 429, headers: { "Cache-Control": "no-store" } }
    );
  }

  const contentType = request.headers.get("content-type") || "";

  // Case 1: Multipart audio upload (Whisper transcription + medical translation)
  if (contentType.includes("multipart/form-data")) {
    if (!isGroqConfigured()) {
      return NextResponse.json(
        {
          fallback: "browser_speech",
          configured: false,
          message:
            "Voice recognition is running in built-in browser mode. Speak directly into your microphone.",
        },
        { status: 200, headers: { "Cache-Control": "no-store" } }
      );
    }

    try {
      const formData = await request.formData();
      const pyVoice = await callPythonFormData<Record<string, unknown>>("/api/voice", formData, 15000);
      if (pyVoice && pyVoice.status === 200 && pyVoice.data?.transcript) {
        return NextResponse.json(pyVoice.data, {
          status: 200,
          headers: { "Cache-Control": "no-store" },
        });
      }
      const audio = formData.get("audio");
      const sourceLang = String(formData.get("sourceLang") || "auto").slice(0, 12);
      const targetLang = String(formData.get("targetLang") || "en").slice(0, 12);

      if (!(audio instanceof Blob) || audio.size === 0) {
        return NextResponse.json(
          { error: "No audio recording was received. Please hold or tap Speak and try again." },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }

      if (audio.size > MAX_AUDIO_BYTES) {
        return NextResponse.json(
          { error: "Recording is too long. Please keep each message under 1 minute." },
          { status: 413, headers: { "Cache-Control": "no-store" } }
        );
      }

      const filename = audio instanceof File && audio.name ? audio.name : "speech.webm";
      const transcribed = await groqTranscribeAudio({
        audioBlob: audio,
        filename,
        languageHint: sourceLang,
      });

      if (!transcribed.text) {
        return NextResponse.json(
          { error: "Could not hear clearly. Please speak closer to the microphone and try again." },
          { status: 422, headers: { "Cache-Control": "no-store" } }
        );
      }

      const resolvedSource =
        sourceLang && sourceLang !== "auto" ? sourceLang : transcribed.detectedLanguage || "en";

      let translatedText = transcribed.text;
      let phoneticNote = "";
      let translationModel = transcribed.model;

      if (resolvedSource.toLowerCase() !== targetLang.toLowerCase()) {
        const translated = await groqTranslateMedicalText({
          text: transcribed.text,
          sourceLang: resolvedSource,
          targetLang,
        });
        translatedText = translated.translatedText;
        phoneticNote = translated.phoneticNote;
        translationModel = translated.model;
      }

      return NextResponse.json(
        {
          transcript: transcribed.text,
          translatedText,
          phoneticNote,
          detectedLanguage: resolvedSource,
          detectedLanguageName: getLanguageFullName(resolvedSource),
          targetLanguage: targetLang,
          targetLanguageName: getLanguageFullName(targetLang),
          provider: "groq",
          speechModel: transcribed.model,
          translationModel,
        },
        { status: 200, headers: { "Cache-Control": "no-store" } }
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Voice translation failed.";
      return NextResponse.json(
        {
          fallback: "browser_speech",
          error:
            msg.includes("401") || msg.includes("403")
              ? "Voice service needs an updated key. Using your device microphone instead."
              : "Could not process the voice clip right now. Please try typing or speaking again.",
        },
        { status: 200, headers: { "Cache-Control": "no-store" } }
      );
    }
  }

  // Case 2: JSON text translation (typed or browser-recognized speech)
  try {
    const body = (await request.json()) as {
      action?: string;
      text?: string;
      sourceLang?: string;
      targetLang?: string;
    };

    const text = (body.text || "").trim().slice(0, 1500);
    const sourceLang = (body.sourceLang || "en").trim().slice(0, 12);
    const targetLang = (body.targetLang || "hi").trim().slice(0, 12);

    if (!text) {
      return NextResponse.json(
        { error: "Please enter or speak a message to translate." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (sourceLang.toLowerCase() === targetLang.toLowerCase()) {
      return NextResponse.json(
        {
          translatedText: text,
          phoneticNote: "",
          sourceLanguage: sourceLang,
          targetLanguage: targetLang,
          provider: "direct",
        },
        { status: 200, headers: { "Cache-Control": "no-store" } }
      );
    }

    const pyTr = await callPythonJson<Record<string, unknown>>("/api/voice", {
      method: "POST",
      body: { text, sourceLang, targetLang },
      timeoutMs: 6000,
    });
    if (pyTr && pyTr.status === 200 && typeof pyTr.data?.translatedText === "string") {
      return NextResponse.json(pyTr.data, {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      });
    }

    if (!isGroqConfigured()) {
      const offline = lookupOfflinePhrase(text, targetLang);
      if (offline) {
        return NextResponse.json(
          {
            translatedText: offline.text,
            phoneticNote: offline.phonetic,
            sourceLanguage: sourceLang,
            targetLanguage: targetLang,
            provider: "offline_phrasebook",
          },
          { status: 200, headers: { "Cache-Control": "no-store" } }
        );
      }
      return NextResponse.json(
        {
          fallback: "local_phrasebook",
          configured: false,
          translatedText: "",
          message:
            "Built-in offline phrasebook handles common medical phrases immediately. Set GROQ_API_KEY on the server for full-sentence translation.",
        },
        { status: 200, headers: { "Cache-Control": "no-store" } }
      );
    }

    const translated = await groqTranslateMedicalText({
      text,
      sourceLang,
      targetLang,
    });

    return NextResponse.json(
      {
        translatedText: translated.translatedText,
        phoneticNote: translated.phoneticNote,
        sourceLanguage: sourceLang,
        sourceLanguageName: getLanguageFullName(sourceLang),
        targetLanguage: targetLang,
        targetLanguageName: getLanguageFullName(targetLang),
        provider: "groq",
        translationModel: translated.model,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      {
        error: "Translation is temporarily busy. Please try again in a moment.",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

export async function GET() {
  const py = await callPythonJson<Record<string, unknown>>("/api/voice", {
    method: "GET",
    timeoutMs: 1500,
  });
  if (py && py.status === 200) {
    return NextResponse.json(
      { ...py.data, backend: "python" },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }
  return NextResponse.json(
    {
      voiceReady: isGroqConfigured(),
      engine: isGroqConfigured() ? "groq_whisper" : "browser_speech",
      supportedLanguages: 27,
      backend: "nextjs",
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
