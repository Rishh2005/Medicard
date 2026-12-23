import {
  ALL_LANGUAGES,
  type AppLanguage,
  getLanguageMeta,
} from "@/lib/i18n/languages";

export type AgentPortal = "patient" | "doctor" | "hospital";

export type AgentAction =
  | { type: "navigate"; path: string; label: string }
  | { type: "set_language"; code: AppLanguage; label: string }
  | {
      type: "translation";
      originalText: string;
      translatedText: string;
      phoneticNote: string;
      sourceLang: string;
      targetLang: string;
      targetLangLabel: string;
    }
  | {
      type: "create_ticket";
      subject: string;
      description: string;
      requiresConfirm: boolean;
      label: string;
    }
  | {
      type: "create_refund";
      referenceId: string;
      amount: number;
      currency: string;
      reason: string;
      requiresConfirm: boolean;
      label: string;
    }
  | {
      type: "update_health";
      field: "bloodGroup" | "allergies" | "currentMedications" | "emergencyContactName" | "emergencyContactPhone";
      value: string;
      requiresConfirm: boolean;
      label: string;
    }
  | {
      type: "call_emergency";
      number: string;
      requiresConfirm: boolean;
      label: string;
    }
  | {
      type: "read_health_summary";
      label: string;
    }
  | {
      type: "open_live_voice";
      label: string;
    }
  | {
      type: "sign_out";
      requiresConfirm: boolean;
      label: string;
    };

export interface HealthSnapshotInput {
  bloodGroup?: string;
  allergies?: string;
  currentMedications?: string;
  conditions?: string[];
  emergencyContactName?: string;
  emergencyContactPhone?: string;
}

// Built-in multilingual phrases so instant translation works even before live keys are set
const BUILTIN_PHRASES: Record<string, Record<string, { text: string; phonetic: string }>> = {
  "i need a doctor": {
    hi: { text: "मुझे डॉक्टर की ज़रूरत है।", phonetic: "Mujhe doctor ki zaroorat hai." },
    bn: { text: "আমার একজন ডাক্তার দরকার।", phonetic: "Amar ekjon daktar dorkar." },
    ta: { text: "எனக்கு மருத்துவர் தேவை.", phonetic: "Enakku maruthuvar thevai." },
    te: { text: "నాకు డాక్టర్ అవసరం.", phonetic: "Naaku doctor avasaram." },
    mr: { text: "मला डॉक्टरांची गरज आहे.", phonetic: "Mala doctoranchi garaj ahe." },
    gu: { text: "મને ડૉક્ટરની જરૂર છે.", phonetic: "Mane doctor-ni jaroor chhe." },
    kn: { text: "ನನಗೆ ವೈದ್ಯರು ಬೇಕು.", phonetic: "Nanage vaidyaru beku." },
    ml: { text: "എനിക്ക് ഒരു ഡോക്ടറെ വേണം.", phonetic: "Enikku oru doctore venam." },
    pa: { text: "ਮੈਨੂੰ ਡਾਕਟਰ ਦੀ ਲੋੜ ਹੈ।", phonetic: "Mainu doctor di lod hai." },
    ur: { text: "مجھے ڈاکٹر کی ضرورت ہے۔", phonetic: "Mujhe doctor ki zaroorat hai." },
    es: { text: "Necesito un médico.", phonetic: "" },
    fr: { text: "J'ai besoin d'un médecin.", phonetic: "" },
    de: { text: "Ich brauche einen Arzt.", phonetic: "" },
    ja: { text: "医者が必要です。", phonetic: "Isha ga hitsuyō desu." },
  },
  "i need help": {
    hi: { text: "मुझे मदद चाहिए।", phonetic: "Mujhe madad chahiye." },
    bn: { text: "আমার সাহায্য দরকার।", phonetic: "Amar shahajjo dorkar." },
    ta: { text: "எனக்கு உதவி தேவை.", phonetic: "Enakku udhavi thevai." },
    te: { text: "నాకు సహాయం కావాలి.", phonetic: "Naaku sahaayam kaavaali." },
    mr: { text: "मला मदत हवी आहे.", phonetic: "Mala madat havi ahe." },
    gu: { text: "મને મદદ જોઈએ છે.", phonetic: "Mane madad joie chhe." },
    kn: { text: "ನನಗೆ ಸಹಾಯ ಬೇಕು.", phonetic: "Nanage sahaaya beku." },
    ml: { text: "എനിക്ക് സഹായം വേണം.", phonetic: "Enikku sahaayam venam." },
    pa: { text: "ਮੈਨੂੰ ਮਦਦ ਚਾਹੀਦੀ ਹੈ।", phonetic: "Mainu madad chahidi hai." },
    ur: { text: "مجھے مدد چاہیے۔", phonetic: "Mujhe madad chahiye." },
    es: { text: "Necesito ayuda.", phonetic: "" },
    fr: { text: "J'ai besoin d'aide.", phonetic: "" },
    de: { text: "Ich brauche Hilfe.", phonetic: "" },
    ja: { text: "助けが必要です。", phonetic: "Tasuke ga hitsuyō desu." },
  },
  "chest pain": {
    hi: { text: "मेरे सीने में दर्द हो रहा है।", phonetic: "Mere seene mein dard ho raha hai." },
    bn: { text: "আমার বুকে ব্যথা হচ্ছে।", phonetic: "Amar buke byatha hochhe." },
    ta: { text: "என் நெஞ்சில் வலி உள்ளது.", phonetic: "En nenjil vali ulladhu." },
    te: { text: "నా ఛాతీలో నొప్పిగా ఉంది.", phonetic: "Naa chaateelo noppiga undi." },
    mr: { text: "माझ्या छातीत दुखत आहे.", phonetic: "Majhya chhatit dukhat ahe." },
    gu: { text: "મારી છાતીમાં દુખાવો થાય છે.", phonetic: "Mari chhatima dukhavo thay chhe." },
    kn: { text: "ನನ್ನ ಎದೆಯಲ್ಲಿ ನೋವಾಗುತ್ತಿದೆ.", phonetic: "Nanna edeyalli novaaguttide." },
    ml: { text: "എന്റെ നെഞ്ചിൽ വേദനയുണ്ട്.", phonetic: "Ente nenjil vedanayund." },
    pa: { text: "ਮੇਰੀ ਛਾਤੀ ਵਿੱਚ ਦਰਦ ਹੈ।", phonetic: "Meri chhati vich dard hai." },
    ur: { text: "میرے سینے میں درد ہے۔", phonetic: "Mere seene mein dard hai." },
    es: { text: "Tengo dolor en el pecho.", phonetic: "" },
    fr: { text: "J'ai mal à la poitrine.", phonetic: "" },
    de: { text: "Ich habe Brustschmerzen.", phonetic: "" },
    ja: { text: "胸が痛いです。", phonetic: "Mune ga itai desu." },
  },
  "call an ambulance": {
    hi: { text: "कृपया एम्बुलेंस बुलाइए।", phonetic: "Kripya ambulance bulaiye." },
    bn: { text: "দয়া করে অ্যাম্বুলেন্স ডাকুন।", phonetic: "Doya kore ambulance dakun." },
    ta: { text: "தயவுசெய்து ஆம்புலன்ஸ் அழையுங்கள்.", phonetic: "Dhayavuseydhu ambulance azhaiyungal." },
    te: { text: "దయచేసి అంబులెన్స్‌ని పిలవండి.", phonetic: "Dayachesi ambulance-ni pilavandi." },
    mr: { text: "कृपया रुग्णवाहिका बोलवा.", phonetic: "Kripya rugnavahika bolva." },
    gu: { text: "કૃપા કરીને એમ્બ્યુલન્સ બોલાવો.", phonetic: "Krupa karine ambulance bolavo." },
    kn: { text: "ದಯವಿಟ್ಟು ಆಂಬ್ಯುಲೆನ್ಸ್ ಕರೆಸಿ.", phonetic: "Dayavittu ambulance karesi." },
    ml: { text: "ദയവായി ആംബുലൻസ് വിളിക്കൂ.", phonetic: "Dayavaayi ambulance vilikku." },
    pa: { text: "ਕਿਰਪਾ ਕਰਕੇ ਐਂਬੂਲੈਂਸ ਬੁਲਾਓ।", phonetic: "Kirpa karke ambulance bulao." },
    ur: { text: "براہ کرم ایمبولینس بلائیں۔", phonetic: "Barae karam ambulance bulayein." },
    es: { text: "Llame a una ambulancia, por favor.", phonetic: "" },
    fr: { text: "Appelez une ambulance s'il vous plaît.", phonetic: "" },
    de: { text: "Bitte rufen Sie einen Krankenwagen.", phonetic: "" },
    ja: { text: "救急車を呼んでください。", phonetic: "Kyūkyūsha o yonde kudasai." },
  },
  "pharmacy": {
    hi: { text: "सबसे नज़दीकी दवाखाना कहाँ है?", phonetic: "Sabse nazdeeki dawakhana kahan hai?" },
    ta: { text: "அருகிலுள்ள மருந்தகம் எங்கே?", phonetic: "Arugilulla marundhagam enge?" },
    te: { text: "దగ్గరలో మందుల షాప్ ఎక్కడ ఉంది?", phonetic: "Daggaralo mandula shop ekkada undi?" },
    bn: { text: "কাছের ওষুধের দোকান কোথায়?", phonetic: "Kacher oshudher dokan kothay?" },
    mr: { text: "जवळचे मेडिकल दुकान कुठे आहे?", phonetic: "Javalche medical dukan kuthe ahe?" },
    es: { text: "¿Dónde está la farmacia más cercana?", phonetic: "" },
    fr: { text: "Où est la pharmacie la plus proche ?", phonetic: "" },
  },
};

export function lookupOfflinePhrase(
  text: string,
  targetLang: string
): { text: string; phonetic: string } | null {
  const norm = text.trim().toLowerCase().replace(/[.?!]+$/g, "");
  for (const [key, map] of Object.entries(BUILTIN_PHRASES)) {
    if (norm === key || norm.includes(key)) {
      const hit = map[targetLang.toLowerCase()];
      if (hit) return hit;
    }
  }
  return null;
}

const LANG_ALIASES: Record<string, AppLanguage> = {};
for (const lang of ALL_LANGUAGES) {
  LANG_ALIASES[lang.code.toLowerCase()] = lang.code;
  LANG_ALIASES[lang.label.toLowerCase()] = lang.code;
  LANG_ALIASES[lang.nativeLabel.toLowerCase()] = lang.code;
}
// Common phonetic aliases
LANG_ALIASES["hindi"] = "hi";
LANG_ALIASES["हिंदी"] = "hi";
LANG_ALIASES["हिन्दी"] = "hi";
LANG_ALIASES["bengali"] = "bn";
LANG_ALIASES["bangla"] = "bn";
LANG_ALIASES["marathi"] = "mr";
LANG_ALIASES["tamil"] = "ta";
LANG_ALIASES["telugu"] = "te";
LANG_ALIASES["gujarati"] = "gu";
LANG_ALIASES["kannada"] = "kn";
LANG_ALIASES["malayalam"] = "ml";
LANG_ALIASES["punjabi"] = "pa";
LANG_ALIASES["urdu"] = "ur";
LANG_ALIASES["odia"] = "or";
LANG_ALIASES["oriya"] = "or";
LANG_ALIASES["assamese"] = "as";
LANG_ALIASES["english"] = "en";
LANG_ALIASES["spanish"] = "es";
LANG_ALIASES["french"] = "fr";
LANG_ALIASES["german"] = "de";
LANG_ALIASES["japanese"] = "ja";

export function matchLanguageFromText(text: string): AppLanguage | null {
  const lower = text.toLowerCase();
  const sortedKeys = Object.keys(LANG_ALIASES).sort((a, b) => b.length - a.length);
  for (const key of sortedKeys) {
    if (key.length <= 2) continue; // skip short ISO codes to avoid false hits like "or", "as", "sa"
    if (lower.includes(key)) return LANG_ALIASES[key];
  }
  return null;
}

export function extractTranslateIntent(
  raw: string,
  defaultTarget: AppLanguage
): { textToTranslate: string; targetLang: AppLanguage } | null {
  const trimmed = raw.trim();
  const quotedMatch = trimmed.match(
    /(?:translate|say|convert|speak)\s+["'“”](.+?)["'“”]\s+(?:to|in|into)\s+([a-zA-Z\u0900-\u0DFF\s]+)/i
  );
  if (quotedMatch) {
    const target = matchLanguageFromText(quotedMatch[2]) || defaultTarget;
    return { textToTranslate: quotedMatch[1].trim(), targetLang: target };
  }

  const plainMatch = trimmed.match(
    /(?:translate|how (?:do|to) (?:i |you )?say)\s+(.+?)\s+(?:to|in|into)\s+([a-zA-Z\u0900-\u0DFF\s]+)\??$/i
  );
  if (plainMatch) {
    const target = matchLanguageFromText(plainMatch[2]) || defaultTarget;
    const cleaned = plainMatch[1].replace(/^["'“”]|["'“”]$/g, "").trim();
    if (cleaned) return { textToTranslate: cleaned, targetLang: target };
  }

  return null;
}

const ROUTE_SPECS: Array<{
  path: string;
  label: string;
  staffOnly?: boolean;
  keywords: string[];
}> = [
  {
    path: "/travel-kit",
    label: "Emergency Card",
    keywords: ["emergency card", "travel kit", "travel aid", "phrasebook", "offline card", "emergency page", "show doctor"],
  },
  {
    path: "/care-network",
    label: "Find Hospitals",
    keywords: ["nearby hospital", "find hospital", "find clinic", "care network", "hospital map", "pharmacy", "pharmacies", "nearest hospital", "clinic map", "hospitals near"],
  },
  {
    path: "/scheduling",
    label: "Appointments",
    keywords: ["appointment", "appointments", "schedule", "scheduling", "book visit", "calendar", "booking"],
  },
  {
    path: "/patients",
    label: "Patients Directory",
    staffOnly: true,
    keywords: ["patient list", "patient directory", "show patients", "view patients", "registered patients", "patients page", "all patients", "open patients"],
  },
  {
    path: "/clinical",
    label: "Medical Records",
    staffOnly: true,
    keywords: ["medical record", "medical records", "clinical", "check-in", "qr scan", "records page"],
  },
  {
    path: "/profile",
    label: "My Health Profile",
    keywords: ["my profile", "my health", "health profile", "health survey", "facility profile", "invite code", "invite codes", "settings", "account"],
  },
  {
    path: "/assistant",
    label: "Voice & Assistant",
    keywords: ["full assistant", "full chat", "open assistant", "voice translator", "open translator"],
  },
  {
    path: "/",
    label: "Home",
    keywords: ["go home", "open home", "dashboard", "home page", "main screen", "doctor desk", "hospital center"],
  },
];

export interface DeterministicAgentResult {
  handled: boolean;
  reply: string;
  spokenReply: string;
  actions: AgentAction[];
}

export function runDeterministicAgent(input: {
  message: string;
  portal: AgentPortal;
  preferredLanguage: AppLanguage;
  targetLanguage: AppLanguage;
  health?: HealthSnapshotInput;
}): DeterministicAgentResult {
  const lower = input.message.trim().toLowerCase();
  const actions: AgentAction[] = [];

  // 1. Emergency detection (highest priority!)
  if (
    /\b(chest pain|heart attack|can'?t breathe|cannot breathe|difficulty breathing|stroke|heavy bleeding|severe bleeding|unconscious|call 112|call 108|call ambulance|ambulance)\b/i.test(
      lower
    )
  ) {
    const reply =
      "If this is an emergency, please call **112** or **108** right away (or **911** in the US/Canada). Sit down safely and ask someone nearby to stay with you. Tap the button below to call **112** immediately, or open your Emergency Card.";
    return {
      handled: true,
      reply,
      spokenReply:
        "If this is an emergency, please call 112 or 108 right away. Sit down safely and stay with someone. I have placed a quick call button on your screen.",
      actions: [
        { type: "call_emergency", number: "112", requiresConfirm: true, label: "Call Emergency 112" },
        { type: "navigate", path: "/travel-kit", label: "Open Emergency Card" },
      ],
    };
  }

  // 2. Sign out intent
  if (/\b(sign ?out|log ?out)\b/i.test(lower)) {
    return {
      handled: true,
      reply: "I can sign you out safely. Tap **Confirm** below whenever you are ready.",
      spokenReply: "Tap confirm on your screen if you would like me to sign you out.",
      actions: [{ type: "sign_out", requiresConfirm: true, label: "Sign Out" }],
    };
  }

  // 3. Language switching intent (e.g., "switch language to Hindi", "change to Tamil", "speak Marathi")
  if (/\b(switch|change|set|speak|use)\b.*\b(language|to|in)\b/i.test(lower) || /^(hindi|tamil|telugu|bengali|marathi|gujarati|kannada|malayalam|punjabi|urdu|english|spanish|french|german|japanese)$/i.test(lower)) {
    const langMatch = matchLanguageFromText(lower);
    if (langMatch && !lower.includes("translate")) {
      const meta = getLanguageMeta(langMatch);
      actions.push({
        type: "set_language",
        code: langMatch,
        label: `Switch language to ${meta.label} (${meta.nativeLabel})`,
      });
      return {
        handled: true,
        reply: `Done! I switched your language to **${meta.label} (${meta.nativeLabel})**.`,
        spokenReply: `Done. Your language is now set to ${meta.label}.`,
        actions,
      };
    }
  }

  // 4. Update own blood group / allergies via voice (checked BEFORE read so "set my blood group to O+" matches update!)
  const bgMatch = input.message.match(
    /\b(?:set|update|change|my)\s+(?:my\s+)?blood\s*(?:group|type)\s+(?:to|is)\s+(AB[+-]|A[+-]|B[+-]|O[+-])(?!\w)/i
  );
  if (bgMatch) {
    const bg = bgMatch[1].toUpperCase();
    return {
      handled: true,
      reply: `I am ready to update your blood group to **${bg}**. Tap **Confirm** below to save it to your profile.`,
      spokenReply: `Tap confirm to save your blood group as ${bg}.`,
      actions: [
        {
          type: "update_health",
          field: "bloodGroup",
          value: bg,
          requiresConfirm: true,
          label: `Save Blood Group: ${bg}`,
        },
      ],
    };
  }

  const allergyMatch = input.message.match(
    /\b(?:add|set|update)\s+(?:my\s+)?allerg(?:y|ies)\s+(?:to|as|is)\s+([^.,!?]{2,80})/i
  );
  if (allergyMatch) {
    const val = allergyMatch[1].trim();
    return {
      handled: true,
      reply: `I can save **${val}** under your allergies. Tap **Confirm** below to update your profile.`,
      spokenReply: `Tap confirm to add ${val} to your allergies.`,
      actions: [
        {
          type: "update_health",
          field: "allergies",
          value: val,
          requiresConfirm: true,
          label: `Save Allergy: ${val}`,
        },
      ],
    };
  }

  // 5. Read user's OWN health summary aloud
  if (
    /\b(my blood group|blood type|my allerg(?:y|ies)|allerg(?:y|ies)|my medicine(?:s)?|my medication(?:s)?|my emergency contact|read my health|health summary)\b/i.test(
      lower
    )
  ) {
    const h = input.health || {};
    const parts: string[] = [];
    if (lower.includes("blood")) {
      parts.push(h.bloodGroup ? `Your blood group is ${h.bloodGroup}.` : "You have not added your blood group yet.");
    } else if (lower.includes("allerg")) {
      parts.push(h.allergies ? `Your listed allergies are: ${h.allergies}.` : "You have no allergies listed.");
    } else if (lower.includes("medicine") || lower.includes("medication")) {
      parts.push(
        h.currentMedications
          ? `Your daily medicines are: ${h.currentMedications}.`
          : "You have no daily medicines listed."
      );
    } else if (lower.includes("emergency contact")) {
      parts.push(
        h.emergencyContactName
          ? `Your emergency contact is ${h.emergencyContactName}${h.emergencyContactPhone ? ` at ${h.emergencyContactPhone}` : ""}.`
          : "You have not added an emergency contact yet."
      );
    } else {
      parts.push(`Blood group: ${h.bloodGroup || "not added"}.`);
      parts.push(`Allergies: ${h.allergies || "none listed"}.`);
      parts.push(`Medicines: ${h.currentMedications || "none listed"}.`);
      if (h.emergencyContactName) {
        parts.push(`Emergency contact: ${h.emergencyContactName}.`);
      }
    }
    const text = parts.join(" ");
    return {
      handled: true,
      reply: text,
      spokenReply: text,
      actions: [{ type: "read_health_summary", label: "Health Summary" }],
    };
  }

  // 6. Refund request intent
  const refundMatch = input.message.match(
    /\brefund\b.*?(?:₹|rs\.?|inr|\$|usd)?\s*(\d+(?:\.\d{1,2})?)/i
  );
  if (refundMatch) {
    const amount = Number(refundMatch[1]);
    const refMatch = input.message.match(/\b((?:INV|ORD|REF|RCPT|BILL)[- ]?\d[\w-]*|#\w+)\b/i);
    const referenceId = refMatch ? refMatch[1].toUpperCase().replace(/\s+/g, "-") : "PENDING-REF";
    return {
      handled: true,
      reply: `I prepared a refund request for **INR ${amount}** (reference **${referenceId}**). Tap **Confirm** below to submit it for team review.`,
      spokenReply: `I prepared a refund request for ${amount} rupees. Please tap confirm to submit it.`,
      actions: [
        {
          type: "create_refund",
          referenceId,
          amount,
          currency: "INR",
          reason: input.message.slice(0, 200),
          requiresConfirm: true,
          label: `Submit Refund: INR ${amount}`,
        },
      ],
    };
  }

  // 7. Support / help request intent
  if (/\b(create|open|send|raise|file)\s+(a\s+)?(support|help)\s+(request|ticket)\b/i.test(lower)) {
    const subject = input.message
      .replace(/^.*?(?:request|ticket)\s*(?:for|about|:)?\s*/i, "")
      .trim()
      .slice(0, 120) || "General help request";
    return {
      handled: true,
      reply: `I prepared a help request: **"${subject}"**. Tap **Confirm** below to send it to our care team.`,
      spokenReply: `I prepared your help request for ${subject}. Tap confirm to send it.`,
      actions: [
        {
          type: "create_ticket",
          subject,
          description: input.message.slice(0, 400),
          requiresConfirm: true,
          label: `Send Help Request`,
        },
      ],
    };
  }

  // 8. Navigation commands (strictly role-checked!)
  const wantsNav = /\b(open|go to|show|take me|navigate|find|bring up|launch|visit)\b/i.test(lower);
  if (wantsNav) {
    for (const spec of ROUTE_SPECS) {
      if (spec.keywords.some((kw) => lower.includes(kw))) {
        if (spec.staffOnly && input.portal === "patient") {
          return {
            handled: true,
            reply:
              "For everyone's privacy, **Patients Directory** and **Medical Records** are available only to verified hospitals and doctors. I can open **My Health Profile** or **Emergency Card** for you instead.",
            spokenReply:
              "That page is only for verified hospitals and doctors. I can open your own health profile or emergency card instead.",
            actions: [
              { type: "navigate", path: "/profile", label: "Open My Health Profile" },
              { type: "navigate", path: "/travel-kit", label: "Open Emergency Card" },
            ],
          };
        }
        return {
          handled: true,
          reply: `Opening **${spec.label}** for you now.`,
          spokenReply: `Opening ${spec.label}.`,
          actions: [{ type: "navigate", path: spec.path, label: `Opened ${spec.label}` }],
        };
      }
    }
  }

  // 9. Start live voice call
  if (/\b(live voice|voice call|talk live|start talking|call mode)\b/i.test(lower)) {
    return {
      handled: true,
      reply: "Starting **Live Talking Mode**. Speak naturally whenever the blue ring pulses.",
      spokenReply: "Live talking mode is ready. How can I help you?",
      actions: [{ type: "open_live_voice", label: "Live Voice Active" }],
    };
  }

  return { handled: false, reply: "", spokenReply: "", actions: [] };
}

export function buildSafeActionAllowlistCheck(
  portal: AgentPortal,
  action: AgentAction
): AgentAction | null {
  if (action.type === "navigate") {
    const allowedPatientPaths = new Set([
      "/",
      "/profile",
      "/travel-kit",
      "/scheduling",
      "/care-network",
      "/assistant",
      "/voice",
    ]);
    const allowedStaffPaths = new Set([
      ...allowedPatientPaths,
      "/patients",
      "/clinical",
    ]);
    const ok =
      portal === "patient"
        ? allowedPatientPaths.has(action.path)
        : allowedStaffPaths.has(action.path);
    return ok ? action : null;
  }
  if (action.type === "set_language") {
    return ALL_LANGUAGES.some((l) => l.code === action.code) ? action : null;
  }
  return action;
}
