import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import {
  type AppLanguage,
  getLanguageMeta,
  isValidLanguage,
} from "@/lib/i18n/languages";
import { resolveEffectiveSpeakLang } from "@/lib/i18n/speech";
import {
  detectPromptInjection,
  maskPiiText,
  SYSTEM_PROMPT_POLICY,
} from "@/lib/server/aiPipeline";
import {
  GROQ_CHAT_FAST_MODEL,
  GROQ_CHAT_SMART_MODEL,
  getLanguageFullName,
  groqChatCompletion,
  groqTranslateMedicalText,
  isGroqConfigured,
  selectGroqModel,
} from "@/lib/server/groq";
import {
  type AgentAction,
  type AgentPortal,
  buildSafeActionAllowlistCheck,
  extractTranslateIntent,
  type HealthSnapshotInput,
  lookupOfflinePhrase,
  runDeterministicAgent,
} from "@/lib/server/voiceAgent";
import {
  findNearbyCareFacilities,
  parseHospitalSearchIntent,
} from "@/lib/server/careNetworkLookup";
import { sanitizeMedicalOutput } from "@/lib/server/antiHallucination";
import { callPythonJson } from "@/lib/server/pythonBridge";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const rateMap = new Map<string, { count: number; resetAt: number }>();
function checkRate(req: NextRequest): boolean {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    "local";
  const now = Date.now();
  const hit = rateMap.get(ip);
  if (!hit || now > hit.resetAt) {
    rateMap.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (hit.count >= 60) return false;
  hit.count += 1;
  return true;
}

interface ChatHistoryTurn {
  role: "user" | "assistant";
  content: string;
}

export async function POST(request: NextRequest) {
  if (!checkRate(request)) {
    return NextResponse.json(
      { error: "Too many messages right now. Please wait a few seconds." },
      { status: 429, headers: { "Cache-Control": "no-store" } }
    );
  }

  let body: {
    message?: string;
    mode?: "chat" | "translate";
    portal?: AgentPortal;
    sourceLang?: string;
    targetLang?: string;
    preferredLanguage?: string;
    health?: HealthSnapshotInput;
    userCoords?: { lat?: number; lng?: number };
    history?: ChatHistoryTurn[];
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const rawMessage = String(body.message || "").trim().slice(0, 1800);
  if (!rawMessage) {
    return NextResponse.json({ error: "Please speak or type a message first." }, { status: 400 });
  }

  const portal: AgentPortal =
    body.portal === "hospital" || body.portal === "doctor" ? body.portal : "patient";
  const mode = body.mode === "translate" ? "translate" : "chat";
  const preferredLang: AppLanguage = isValidLanguage(body.preferredLanguage)
    ? body.preferredLanguage
    : "en";
  const sourceLang: AppLanguage = isValidLanguage(body.sourceLang) ? body.sourceLang : preferredLang;
  const targetLang: AppLanguage = isValidLanguage(body.targetLang)
    ? body.targetLang
    : preferredLang === "hi"
    ? "en"
    : "hi";

  // Delegate to the Python chatbot backend when running (handles SQLite history, OSM, RAG, automation & guardrails)
  const pyRes = await callPythonJson<Record<string, unknown>>("/api/agent", {
    method: "POST",
    body: {
      message: rawMessage,
      mode,
      portal,
      sourceLang,
      targetLang,
      preferredLanguage: preferredLang,
      health: body.health,
      userCoords: body.userCoords,
      history: body.history,
    },
    timeoutMs: 9000,
  });
  if (pyRes && pyRes.status === 200 && typeof pyRes.data?.reply === "string") {
    return NextResponse.json(pyRes.data, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  }

  // Safety check: block prompt injection attempts calmly
  const injection = detectPromptInjection(rawMessage);
  if (injection.blocked) {
    return NextResponse.json(
      {
        reply:
          "I can only help with health questions, translations, appointments, and MediCard tasks. How can I help you with your care today?",
        spokenReply:
          "I can only help with health questions, translations, and MediCard tasks. How can I help you today?",
        actions: [],
        provider: "safety",
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  // Mask private PII before sending text to any external AI provider
  const piiMasked = maskPiiText(rawMessage).masked;

  // Helper to run translation cleanly (Groq Llama 3.3 -> built-in emergency phrase fallback)
  const runTranslation = async (
    text: string,
    from: AppLanguage,
    to: AppLanguage
  ): Promise<AgentAction> => {
    const targetMeta = getLanguageMeta(to);
    if (isGroqConfigured()) {
      try {
        const res = await groqTranslateMedicalText({
          text,
          sourceLang: from,
          targetLang: to,
        });
        return {
          type: "translation",
          originalText: text,
          translatedText: res.translatedText,
          phoneticNote: res.phoneticNote,
          sourceLang: from,
          targetLang: to,
          targetLangLabel: `${targetMeta.nativeLabel} · ${targetMeta.label}`,
        };
      } catch {
        // Fallback below
      }
    }

    const offline = lookupOfflinePhrase(text, to);
    if (offline) {
      return {
        type: "translation",
        originalText: text,
        translatedText: offline.text,
        phoneticNote: offline.phonetic,
        sourceLang: from,
        targetLang: to,
        targetLangLabel: `${targetMeta.nativeLabel} · ${targetMeta.label}`,
      };
    }

    return {
      type: "translation",
      originalText: text,
      translatedText: text,
      phoneticNote:
        "Live translation activates once the server key is configured. Quick phrases like 'I need a doctor', 'Chest pain', and 'Call an ambulance' translate offline anytime.",
      sourceLang: from,
      targetLang: to,
      targetLangLabel: `${targetMeta.nativeLabel} · ${targetMeta.label}`,
    };
  };

  // Case A: Explicit Translate Mode in the unified ChatGPT-style composer
  if (mode === "translate") {
    const tr = await runTranslation(rawMessage, sourceLang, targetLang);
    const meta = getLanguageMeta(targetLang);
    const translatedStr = tr.type === "translation" ? tr.translatedText : rawMessage;
    return NextResponse.json(
      {
        reply: translatedStr,
        spokenReply: translatedStr,
        speakLang: targetLang,
        actions: [tr],
        provider: isGroqConfigured() ? "groq" : "offline_phrasebook",
        targetLangLabel: meta.label,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  // Case B: Inline translate request ("translate 'I need a doctor' to Tamil")
  const translateIntent = extractTranslateIntent(rawMessage, targetLang);
  if (translateIntent) {
    const tr = await runTranslation(
      translateIntent.textToTranslate,
      sourceLang,
      translateIntent.targetLang
    );
    const meta = getLanguageMeta(translateIntent.targetLang);
    const translatedStr =
      tr.type === "translation" ? tr.translatedText : translateIntent.textToTranslate;
    return NextResponse.json(
      {
        reply: `Here is the **${meta.label}** translation:\n\n**${translatedStr}**`,
        spokenReply: translatedStr,
        speakLang: translateIntent.targetLang,
        actions: [tr],
        provider: isGroqConfigured() ? "groq" : "offline_phrasebook",
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  // Case C0: Real geospatial lookup for hospital/clinic/pharmacy queries (NEVER let LLM fabricate facilities!)
  const hospitalIntent = parseHospitalSearchIntent(rawMessage);
  if (hospitalIntent.isHospitalQuery) {
    const rawLat = body.userCoords?.lat;
    const rawLng = body.userCoords?.lng;
    const hasValidCoords =
      typeof rawLat === "number" &&
      typeof rawLng === "number" &&
      Number.isFinite(rawLat) &&
      Number.isFinite(rawLng) &&
      Math.abs(rawLat) <= 90 &&
      Math.abs(rawLng) <= 180;

    if (!hospitalIntent.locationQuery && !hasValidCoords) {
      const mapPath = `/care-network?autolocate=1&type=${hospitalIntent.category}`;
      const reply =
        "To make sure you only see real, verified hospitals, I never guess or invent facility names or phone numbers. I am opening the **Care Network Map** now—tap **GPS** or write any city, neighborhood, or pincode in the search box to see nearby hospitals directly on the map.";
      return NextResponse.json(
        {
          reply,
          spokenReply:
            "Opening the Care Network Map now. Tap GPS or write your city or area name to see real nearby hospitals on the map.",
          speakLang: preferredLang,
          actions: [
            {
              type: "navigate",
              path: mapPath,
              label: "Open Care Network Map",
            },
          ],
          provider: "openstreetmap_locator",
        },
        { status: 200, headers: { "Cache-Control": "no-store" } }
      );
    }

    const lookup = await findNearbyCareFacilities({
      query: hospitalIntent.locationQuery || undefined,
      lat: hasValidCoords ? rawLat : undefined,
      lng: hasValidCoords ? rawLng : undefined,
      category: hospitalIntent.category,
      radiusKm: hospitalIntent.radiusKm,
      limit: 6,
    });

    const queryParam = hospitalIntent.locationQuery
      ? `q=${encodeURIComponent(hospitalIntent.locationQuery)}&type=${hospitalIntent.category}`
      : `autolocate=1&type=${hospitalIntent.category}`;
    const mapPath = `/care-network?${queryParam}`;

    if (lookup.facilities.length === 0) {
      const reply =
        (lookup.notice ||
          `I could not find verified OpenStreetMap listings within ${lookup.radiusKm} km right now.`) +
        " Opening the **Care Network Map** so you can write another nearby area or adjust the search radius.";
      return NextResponse.json(
        {
          reply,
          spokenReply:
            "Opening the Care Network Map so you can type a nearby area or widen the search radius.",
          speakLang: preferredLang,
          actions: [{ type: "navigate", path: mapPath, label: "Open Care Network Map" }],
          provider: "openstreetmap_locator",
        },
        { status: 200, headers: { "Cache-Control": "no-store" } }
      );
    }

    const lines = lookup.facilities.map((f, idx) => {
      const phonePart = f.phone ? ` · Phone: ${f.phone}` : "";
      return `${idx + 1}. **${f.name}** (${f.distanceKm} km) — ${f.address}${phonePart}`;
    });

    const reply = [
      `Here are real verified ${hospitalIntent.category === "pharmacy" ? "pharmacies" : hospitalIntent.category === "clinic" ? "clinics" : "hospitals"} near **${lookup.resolvedAreaLabel}** (within ${lookup.radiusKm} km, via OpenStreetMap):`,
      "",
      ...lines,
      "",
      "I am also opening these on the **Care Network Map** where you can get directions, call directly, or schedule a visit.",
    ].join("\n");

    const topSpoken = lookup.facilities
      .slice(0, 3)
      .map((f) => `${f.name}, ${f.distanceKm} kilometers away`)
      .join("; ");

    return NextResponse.json(
      {
        reply,
        spokenReply: `Found ${lookup.facilities.length} real facilities near ${lookup.resolvedAreaLabel}, including ${topSpoken}. Opening them on the map now.`,
        speakLang: preferredLang,
        actions: [
          {
            type: "navigate",
            path: mapPath,
            label: `Show ${lookup.facilities.length} on Care Network Map`,
          },
        ],
        provider: "openstreetmap_locator",
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  // Case C: Instant deterministic in-app automation (navigation, language, health summary, refund, ticket, emergency)
  const det = runDeterministicAgent({
    message: rawMessage,
    portal,
    preferredLanguage: preferredLang,
    targetLanguage: targetLang,
    health: body.health,
  });
  if (det.handled) {
    const safeActions = det.actions
      .map((a) => buildSafeActionAllowlistCheck(portal, a))
      .filter((a): a is AgentAction => Boolean(a));
    return NextResponse.json(
      {
        reply: det.reply,
        spokenReply: det.spokenReply,
        speakLang: det.speakLang || resolveEffectiveSpeakLang(preferredLang, det.spokenReply || det.reply),
        actions: safeActions,
        provider: "instant_agent",
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  // Case D: Conversational Medical Q&A + Smart Action Understanding (Groq primary -> Gemini fallback -> calm guide)
  const history: ChatHistoryTurn[] = Array.isArray(body.history)
    ? body.history
        .filter(
          (t): t is ChatHistoryTurn =>
            Boolean(t && (t.role === "user" || t.role === "assistant") && typeof t.content === "string")
        )
        .slice(-8)
        .map((t) => ({ role: t.role, content: maskPiiText(t.content).masked.slice(0, 600) }))
    : [];

  const langName = getLanguageFullName(preferredLang);
  const roleNote =
    portal === "patient"
      ? "You are speaking with a patient or older family member. Keep answers warm, concise (2-4 short sentences unless detail is requested), and super easy to read and listen to aloud."
      : `You are speaking with verified ${portal} staff. Keep answers clear, calm, and practical.`;

  const systemContent = [
    SYSTEM_PROMPT_POLICY,
    roleNote,
    `Default user language: ${langName}. If the user speaks or writes in another Indian language (Hindi, Bengali, Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam, Punjabi, Urdu, Odia, Assamese, Maithili, Santali, Kashmiri, Nepali, Konkani, Sindhi, Dogri, Manipuri, Bodo, Sanskrit) or code-mixed speech (Hinglish, Tanglish, Banglish), reply naturally in that exact same language or style using clear everyday words suitable for speaking aloud.`,
    "NEVER invent, guess, or fabricate hospital names, clinic addresses, distances, or phone numbers. If the user wants nearby hospitals, tell them to open Find Hospitals (/care-network) and enter their city or tap GPS.",
    "You can also briefly mention that the user can ask you to open any page (Emergency Card, Find Hospitals, Appointments, My Health, or Patients for staff), translate into any of 22 Indian languages, or read their health summary aloud.",
  ].join("\n\n");

  if (isGroqConfigured()) {
    const pick = selectGroqModel(piiMasked);
    const messages = [
      { role: "system" as const, content: systemContent },
      ...history.map((h) => ({ role: h.role, content: h.content })),
      { role: "user" as const, content: piiMasked },
    ];
    try {
      const res = await groqChatCompletion({
        model: pick.model || GROQ_CHAT_SMART_MODEL,
        messages,
        temperature: 0.35,
        maxTokens: 900,
      });
      const cleanPrimary = sanitizeMedicalOutput(res.text, false).text;
      return NextResponse.json(
        {
          reply: cleanPrimary,
          spokenReply: cleanPrimary.replace(/\*\*/g, "").slice(0, 500),
          speakLang: resolveEffectiveSpeakLang(preferredLang, cleanPrimary),
          actions: [],
          provider: "groq",
        },
        { status: 200, headers: { "Cache-Control": "no-store" } }
      );
    } catch {
      try {
        const retry = await groqChatCompletion({
          model: GROQ_CHAT_FAST_MODEL,
          messages,
          temperature: 0.35,
          maxTokens: 900,
        });
        const cleanRetry = sanitizeMedicalOutput(retry.text, false).text;
        return NextResponse.json(
          {
            reply: cleanRetry,
            spokenReply: cleanRetry.replace(/\*\*/g, "").slice(0, 500),
            speakLang: resolveEffectiveSpeakLang(preferredLang, cleanRetry),
            actions: [],
            provider: "groq",
          },
          { status: 200, headers: { "Cache-Control": "no-store" } }
        );
      } catch {
        // Fall through to Gemini / calm offline guidance
      }
    }
  }

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (geminiKey) {
    try {
      const ai = new GoogleGenAI({
        apiKey: geminiKey,
        httpOptions: { headers: { "User-Agent": "aistudio-build" } },
      });
      const interaction = await ai.interactions.create({
        model: "gemini-2.5-flash",
        input: piiMasked,
        system_instruction: systemContent,
      });
      const text = interaction.output_text?.trim() || "";
      if (text) {
        const cleanGem = sanitizeMedicalOutput(text, false).text;
        return NextResponse.json(
          {
            reply: cleanGem,
            spokenReply: cleanGem.replace(/\*\*/g, "").slice(0, 500),
            speakLang: resolveEffectiveSpeakLang(preferredLang, cleanGem),
            actions: [],
            provider: "gemini",
          },
          { status: 200, headers: { "Cache-Control": "no-store" } }
        );
      }
    } catch {
      // Fall through cleanly
    }
  }

  // Calm built-in guidance (never crashes with 500!)
  const fallbackReply = [
    "I am your MediCard Voice Assistant—here to help even right now!",
    "You can say or tap commands like:",
    "• **\"Open my emergency card\"**",
    "• **\"Find nearby hospitals\"**",
    "• **\"Switch language to Hindi\"** (or any of 22 Indian languages)",
    "• **\"Read my allergies\"** or **\"Read my blood group\"**",
    "• **\"Translate I need a doctor to Tamil\"**",
    "• **\"Book an appointment\"** or **\"Request a refund of 500\"**",
    "",
    "For urgent medical emergencies, call **112** or **108** immediately.",
  ].join("\n");

  return NextResponse.json(
    {
      reply: fallbackReply,
      spokenReply:
        "I can open your emergency card, find nearby hospitals, switch languages, read your allergies, or translate common medical phrases right now. Just tell me what you need.",
      speakLang: preferredLang,
      actions: [],
      provider: "care_guide",
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
