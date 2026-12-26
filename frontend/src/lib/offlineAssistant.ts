import {
  ALL_LANGUAGES,
  type AppLanguage,
  getLanguageMeta,
} from "@/lib/i18n/languages";
import {
  type AgentAction,
  type AgentPortal,
  type HealthSnapshotInput,
  lookupOfflinePhrase,
} from "@/lib/server/voiceAgent";

const OFFLINE_PHRASES: Array<{
  keys: string[];
  translations: Record<string, { text: string; phonetic: string }>;
}> = [
  {
    keys: ["i need a doctor", "need doctor", "call a doctor"],
    translations: {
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
      or: { text: "ମୋତେ ଜଣେ ଡାକ୍ତର ଦରକାର।", phonetic: "Mote jane daktara darakara." },
      as: { text: "মোক এজন ডাক্তৰ লাগে।", phonetic: "Mok ejon daktar lage." },
      es: { text: "Necesito un médico.", phonetic: "" },
      fr: { text: "J'ai besoin d'un médecin.", phonetic: "" },
      de: { text: "Ich brauche einen Arzt.", phonetic: "" },
      ja: { text: "医者が必要です。", phonetic: "Isha ga hitsuyo desu." },
    },
  },
  {
    keys: ["i need help", "help me", "please help"],
    translations: {
      hi: { text: "कृपया मेरी मदद कीजिए।", phonetic: "Kripya meri madad kijiye." },
      bn: { text: "দয়া করে আমাকে সাহায্য করুন।", phonetic: "Doya kore amake shahajjo korun." },
      ta: { text: "தயவுசெய்து எனக்கு உதவுங்கள்.", phonetic: "Dhayavuseydhu enakku udhavungal." },
      te: { text: "దయచేసి నాకు సహాయం చేయండి.", phonetic: "Dayachesi naaku sahaayam cheyandi." },
      mr: { text: "कृपया मला मदत करा.", phonetic: "Kripya mala madat kara." },
      gu: { text: "કૃપા કરીને મને મદદ કરો.", phonetic: "Krupa karine mane madad karo." },
      kn: { text: "ದಯವಿಟ್ಟು ನನಗೆ ಸಹಾಯ ಮಾಡಿ.", phonetic: "Dayavittu nanage sahaaya maadi." },
      ml: { text: "ദയവായി എന്നെ സഹായിക്കൂ.", phonetic: "Dayavaayi enne sahaayikku." },
      pa: { text: "ਕਿਰਪਾ ਕਰਕੇ ਮੇਰੀ ਮਦਦ ਕਰੋ।", phonetic: "Kirpa karke meri madad karo." },
      ur: { text: "براہ کرم میری مدد کریں۔", phonetic: "Barae karam meri madad karein." },
      es: { text: "Por favor, ayúdeme.", phonetic: "" },
      fr: { text: "Aidez-moi s'il vous plaît.", phonetic: "" },
      de: { text: "Bitte helfen Sie mir.", phonetic: "" },
      ja: { text: "助けてください。", phonetic: "Tasukete kudasai." },
    },
  },
  {
    keys: ["chest pain", "pain in chest", "heart pain"],
    translations: {
      hi: { text: "मेरे सीने में दर्द हो रहा है।", phonetic: "Mere seene mein dard ho raha hai." },
      bn: { text: "আমার বুকে ব্যথা হচ্ছে।", phonetic: "Amar buke byatha hochhe." },
      ta: { text: "என் நெஞ்சில் வலி உள்ளது.", phonetic: "En nenjil vali ulladhu." },
      te: { text: "నా ఛాతీలో నొప్పిగా ఉంది.", phonetic: "Naa chaateelo noppiga undi." },
      mr: { text: "माझ्या छातीत दुखत आहे.", phonetic: "Majhya chhatit dukhat ahe." },
      gu: { text: "મારી છાતીમાં દુખાવો થાય છે.", phonetic: "Mari chhatima dukhavo thay chhe." },
      kn: { text: "ನನ್ನ ಎದೆಯಲ್ಲಿ ನೋವು ಇದೆ.", phonetic: "Nanna edeyalli novu ide." },
      ml: { text: "എന്റെ നെഞ്ചിൽ വേദനയുണ്ട്.", phonetic: "Ente nenjil vedanayund." },
      pa: { text: "ਮੇਰੀ ਛਾਤੀ ਵਿੱਚ ਦਰਦ ਹੈ।", phonetic: "Meri chhati vich dard hai." },
      ur: { text: "میرے سینے میں درد ہو رہا ہے۔", phonetic: "Mere seene mein dard ho raha hai." },
    },
  },
  {
    keys: ["ambulance", "call an ambulance"],
    translations: {
      hi: { text: "कृपया एम्बुलेंस बुलाइए।", phonetic: "Kripya ambulance bulaiye." },
      ta: { text: "தயவுசெய்து ஆம்புலன்ஸ் அழையுங்கள்.", phonetic: "Dhayavuseydhu ambulance azhaiyungal." },
      te: { text: "దయచేసి అంబులెన్స్ పిలవండి.", phonetic: "Dayachesi ambulance pilavandi." },
      bn: { text: "দয়া করে অ্যাম্বুলেন্স ডাকুন।", phonetic: "Doya kore ambulance dakun." },
      mr: { text: "कृपया रुग्णवाहिका बोलवा.", phonetic: "Kripya rugnavahika bolva." },
      gu: { text: "એમ્બ્યુલન્સ બોલાવો.", phonetic: "Ambulance bolavo." },
      kn: { text: "ದಯವಿಟ್ಟು ಆಂಬ್ಯುಲೆನ್ಸ್ ಕರೆಸಿ.", phonetic: "Dayavittu ambulance karesi." },
      ml: { text: "ദയവായി ആംബുലൻസ് വിളിക്കൂ.", phonetic: "Dayavaayi ambulance vilikku." },
      pa: { text: "ਕਿਰਪਾ ਕਰਕੇ ਐਂਬੂਲੈਂਸ ਬੁਲਾਓ।", phonetic: "Kirpa karke ambulance bulao." },
      ur: { text: "براہ کرم ایمبولینس بلائیں۔", phonetic: "Barae karam ambulance bulayein." },
    },
  },
  {
    keys: ["pharmacy", "medicine shop", "medical store"],
    translations: {
      hi: { text: "पास में दवा की दुकान कहाँ है?", phonetic: "Paas mein dawa ki dukaan kahan hai?" },
      ta: { text: "அருகில் மருந்தகம் எங்கே?", phonetic: "Arugil marundhagam enge?" },
      te: { text: "దగ్గరలో మందుల షాప్ ఎక్కడ ఉంది?", phonetic: "Daggaralo mandula shop ekkada undi?" },
      bn: { text: "কাছে ওষুধের দোকান কোথায়?", phonetic: "Kache oshudher dokan kothay?" },
      mr: { text: "जवळ मेडिकल दुकान कुठे आहे?", phonetic: "Javal medical dukan kuthe ahe?" },
      gu: { text: "નજીકમાં દવાની દુકાન ક્યાં છે?", phonetic: "Najikma dawani dukan kyan chhe?" },
      kn: { text: "ಹತ್ತಿರದ ಮೆಡಿಕಲ್ ಶಾಪ್ ಎಲ್ಲಿದೆ?", phonetic: "Hattirada medical shop ellide?" },
      ml: { text: "അടുത്ത് മെഡിക്കൽ ഷോപ്പ് എവിടെയാണ്?", phonetic: "Aduthu medical shop evideyaanu?" },
    },
  },
  {
    keys: ["allergic", "allergy"],
    translations: {
      hi: { text: "मुझे इस दवा से एलर्जी है।", phonetic: "Mujhe is dawa se allergy hai." },
      ta: { text: "எனக்கு இந்த மருந்துக்கு ஒவ்வாமை உள்ளது.", phonetic: "Enakku indha marundhukku ovvaamai ulladhu." },
      te: { text: "నాకు ఈ మందు అంటే అలర్జీ ఉంది.", phonetic: "Naaku ee mandu ante allergy undi." },
      bn: { text: "এই ওষুধে আমার অ্যালার্জি আছে।", phonetic: "Ei oshudhe amar allergy ache." },
      mr: { text: "मला या औषधाची ॲलर्जी आहे.", phonetic: "Mala ya aushadhachi allergy ahe." },
    },
  },
  {
    keys: ["water", "i need water"],
    translations: {
      hi: { text: "कृपया मुझे पीने का पानी दीजिए।", phonetic: "Kripya mujhe peene ka paani dijiye." },
      ta: { text: "தயவுசெய்து குடிக்கத் தண்ணீர் கொடுங்கள்.", phonetic: "Dhayavuseydhu kudikka thanneer kodungal." },
      te: { text: "దయచేసి తాగడానికి నీళ్లు ఇవ్వండి.", phonetic: "Dayachesi thaagadaniki neellu ivvandi." },
      bn: { text: "দয়া করে খাবার জল দিন।", phonetic: "Doya kore khabar jol din." },
      mr: { text: "कृपया पिण्याचे पाणी द्या.", phonetic: "Kripya pinyache paani dya." },
    },
  },
];

export function translateOffline(
  text: string,
  targetLang: AppLanguage
): { text: string; phonetic: string } | null {
  const norm = text.trim().toLowerCase().replace(/[.?!]+$/g, "");
  for (const row of OFFLINE_PHRASES) {
    if (row.keys.some((k) => norm === k || norm.includes(k))) {
      const hit = row.translations[targetLang];
      if (hit) return hit;
    }
  }
  return lookupOfflinePhrase(text, targetLang);
}

const LANG_ALIASES: Record<string, AppLanguage> = {};
for (const lang of ALL_LANGUAGES) {
  if (lang.label.length > 2) LANG_ALIASES[lang.label.toLowerCase()] = lang.code;
  LANG_ALIASES[lang.nativeLabel.toLowerCase()] = lang.code;
}
Object.assign(LANG_ALIASES, {
  hindi: "hi", "हिंदी": "hi", "हिन्दी": "hi", hinglish: "hi",
  bengali: "bn", bangla: "bn", "বাংলা": "bn",
  marathi: "mr", "मराठी": "mr",
  tamil: "ta", "தமிழ்": "ta",
  telugu: "te", "తెలుగు": "te",
  gujarati: "gu", "ગુજરાતી": "gu",
  kannada: "kn", "ಕನ್ನಡ": "kn",
  malayalam: "ml", "മലയാളം": "ml",
  punjabi: "pa", "ਪੰਜਾਬੀ": "pa",
  urdu: "ur", "اردو": "ur",
  odia: "or", oriya: "or", "ଓଡ଼ିଆ": "or",
  assamese: "as", "অসমীয়া": "as",
  maithili: "mai", "मैथिली": "mai",
  santali: "sat", "संताली": "sat",
  kashmiri: "ks", "کٲشُر": "ks",
  nepali: "ne", "नेपाली": "ne",
  konkani: "kok", "कोंकणी": "kok",
  sindhi: "sd", "سنڌي": "sd",
  dogri: "doi", "डोगरी": "doi",
  manipuri: "mni", meitei: "mni", "মৈতৈলোন্": "mni",
  bodo: "brx", "बड़ो": "brx",
  sanskrit: "sa", "संस्कृत": "sa",
  english: "en", angrezi: "en",
  spanish: "es", french: "fr", german: "de", japanese: "ja",
});

function findLanguage(text: string): AppLanguage | null {
  const lower = text.toLowerCase();
  const keys = Object.keys(LANG_ALIASES).sort((a, b) => b.length - a.length);
  for (const k of keys) {
    if (lower.includes(k)) return LANG_ALIASES[k];
  }
  return null;
}

export interface LocalBrainResult {
  matched: boolean;
  reply: string;
  spokenReply: string;
  speakLang?: string;
  actions: AgentAction[];
}

/**
 * Ultra-fast local voice & chat router running directly in the browser.
 * Gives zero-lag responses for commands, emergencies, health card reads, and offline chat!
 */
export function runLocalVoiceBrain(input: {
  message: string;
  portal: AgentPortal;
  mode: "chat" | "translate";
  preferredLanguage: AppLanguage;
  targetLang: AppLanguage;
  health?: HealthSnapshotInput;
  offlineOnly?: boolean;
}): LocalBrainResult {
  const raw = input.message.trim();
  const lower = raw.toLowerCase();

  // Emergency priority (instant, zero latency — English + Hinglish + Indic scripts!)
  if (
    /(?:\b(?:chest pain|heart attack|can'?t breathe|cannot breathe|difficulty breathing|stroke|heavy bleeding|severe bleeding|unconscious|call 112|call 108|ambulance|seene mein dard|chhati mein dard|saans nahi aa rahi|dil ka daura|behosh|ambulance bulao|buke byatha|nenju vali|chaati noppi|chhatit dukhat)\b|सीने में दर्द|छाती में दर्द|सांस नहीं आ रही|एम्बुलेंस|बेहोश|বুকে ব্যথা|நெஞ்சு வலி|ఛాతీ నొప్పి|छातीत दुखत|છાતીમાં દુખાવો|ಎದೆ ನೋವು|നെഞ്ചുവേദന|ਛਾਤੀ ਵਿੱਚ ਦਰਦ|سینے میں درد)/i.test(
      raw
    )
  ) {
    const isDeva = /[\u0900-\u097F]/.test(raw) || /\b(seene mein|chhati mein|saans nahi|dil ka daura|behosh|ambulance bulao)\b/i.test(lower);
    const isTa = /[\u0B80-\u0BFF]/.test(raw);
    const isBn = /[\u0980-\u09FF]/.test(raw);
    const isTe = /[\u0C00-\u0C7F]/.test(raw);
    const reply = isDeva
      ? "आपात स्थिति में कृपया तुरंत **112** या **108** पर कॉल करें। शांत होकर बैठ जाएं और पास के किसी व्यक्ति को साथ रखें।"
      : isTa
      ? "அவசரநிலையில் உடனடியாக **112** அல்லது **108** எண்ணிற்கு அழைக்கவும்."
      : isBn
      ? "জরুরি অবস্থায় অনুগ্রহ করে অবিলম্বে **112** বা **108**-এ কল করুন।"
      : isTe
      ? "అత్యవసర పరిస్థితిలో వెంటనే **112** లేదా **108**కు కాల్ చేయండి."
      : "Emergency help: Please call **112** or **108** right away. Sit down calmly and ask someone nearby to stay with you.";
    const spoken = isDeva
      ? "आपात स्थिति में कृपया तुरंत 112 या 108 पर कॉल करें।"
      : isTa
      ? "அவசரநிலையில் உடனடியாக 112 அல்லது 108 எண்ணிற்கு அழைக்கவும்."
      : isBn
      ? "জরুরি অবস্থায় অনুগ্রহ করে অবিলম্বে 112 বা 108-এ কল করুন।"
      : isTe
      ? "అత్యవసర పరిస్థితిలో వెంటనే 112 లేదా 108కు కాల్ చేయండి."
      : "If this is an emergency, please call 112 or 108 right away. I opened your emergency call button.";
    const speakLang = isDeva ? "hi" : isTa ? "ta" : isBn ? "bn" : isTe ? "te" : "en";
    return {
      matched: true,
      reply,
      spokenReply: spoken,
      speakLang,
      actions: [
        { type: "call_emergency", number: "112", requiresConfirm: true, label: "Call Emergency 112" },
        { type: "navigate", path: "/health-card", label: "Open QR Health Card" },
      ],
    };
  }

  // Sign out
  if (/\b(sign ?out|log ?out)\b/i.test(lower)) {
    return {
      matched: true,
      reply: "Tap **Confirm** below to sign out safely.",
      spokenReply: "Tap confirm to sign out.",
      actions: [{ type: "sign_out", requiresConfirm: true, label: "Sign Out" }],
    };
  }

  // Medicine / appointment reminders (instant!)
  const remMatch = raw.match(
    /\b(?:remind me to|set a reminder (?:to|for)|create a reminder (?:to|for)|add reminder (?:to|for))\s+(.+)$/i
  );
  if (remMatch) {
    const body = remMatch[1].trim().replace(/[.]+$/, "");
    let dueText = "Today";
    let title = body;
    const timeMatch = body.match(
      /\b(?:at|by|on|tomorrow(?:\s+at)?)\s+([0-9]{1,2}(?::[0-9]{2})?\s*(?:am|pm)?|morning|afternoon|evening|night|tomorrow(?:\s+[a-z]+)?)\b/i
    );
    if (timeMatch && typeof timeMatch.index === "number") {
      dueText = timeMatch[0].trim();
      title = body.slice(0, timeMatch.index).trim().replace(/[,.]+$/, "") || body;
    }
    title = title.slice(0, 140);
    const kind: "medicine" | "appointment" | "water" | "general" =
      /\b(doctor|visit|appointment|checkup|clinic|hospital)\b/i.test(title)
        ? "appointment"
        : /\b(water|hydrat|drink)\b/i.test(title)
        ? "water"
        : "medicine";
    return {
      matched: true,
      reply: `I prepared a **${kind} reminder**: **"${title}"** (${dueText}). Tap **Confirm** below to save it.`,
      spokenReply: `Tap confirm to save your reminder for ${title}, ${dueText}.`,
      actions: [
        {
          type: "create_reminder",
          title,
          dueText,
          kind,
          requiresConfirm: true,
          label: `Save Reminder: ${title}`,
        },
      ],
    };
  }

  // Update blood group (before read!)
  const bgMatch = raw.match(
    /\b(?:set|update|change|my)\s+(?:my\s+)?blood\s*(?:group|type)\s+(?:to|is)\s+(AB[+-]|A[+-]|B[+-]|O[+-])(?!\w)/i
  );
  if (bgMatch) {
    const bg = bgMatch[1].toUpperCase();
    return {
      matched: true,
      reply: `Ready to save your blood group as **${bg}**. Tap **Confirm** below.`,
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

  // Read own health info (instant!)
  if (
    /\b(my blood group|blood type|my allerg(?:y|ies)|my medicine(?:s)?|my medication(?:s)?|my emergency contact|read my health|health summary)\b/i.test(
      lower
    )
  ) {
    const h = input.health || {};
    const parts: string[] = [];
    if (lower.includes("blood")) {
      parts.push(h.bloodGroup ? `Your blood group is ${h.bloodGroup}.` : "No blood group saved yet.");
    } else if (lower.includes("allerg")) {
      parts.push(h.allergies ? `Your allergies are: ${h.allergies}.` : "No allergies listed.");
    } else if (lower.includes("medicine") || lower.includes("medication")) {
      parts.push(h.currentMedications ? `Daily medicines: ${h.currentMedications}.` : "No daily medicines listed.");
    } else if (lower.includes("emergency contact")) {
      parts.push(
        h.emergencyContactName
          ? `Emergency contact: ${h.emergencyContactName}${h.emergencyContactPhone ? ` (${h.emergencyContactPhone})` : ""}.`
          : "No emergency contact added yet."
      );
    } else {
      parts.push(`Blood group: ${h.bloodGroup || "not added"}.`);
      parts.push(`Allergies: ${h.allergies || "none"}.`);
      parts.push(`Medicines: ${h.currentMedications || "none"}.`);
    }
    const text = parts.join(" ");
    return {
      matched: true,
      reply: text,
      spokenReply: text,
      actions: [{ type: "read_health_summary", label: "Health Summary" }],
    };
  }

  // Language switch (instant — English + Hinglish + Indic scripts!)
  if (
    (/\b(switch|change|set|use)\b.*\b(language|to|in)\b/i.test(lower) ||
      /\b(mein|me|la|lo|te)\s+(bolo|bol|baat|batao|badlo|pesu|maatlaadu|change|karo)\b/i.test(lower) ||
      /(में बदल|में बोल|भाषा बदल|தமிழுக்கு மாற்று|తెలుగులో మార్చు|বাংলায় বদলাও)/.test(raw)) &&
    !lower.includes("translate")
  ) {
    const matchedLang = findLanguage(raw);
    if (matchedLang) {
      const meta = getLanguageMeta(matchedLang);
      return {
        matched: true,
        reply: `Language switched to **${meta.label} (${meta.nativeLabel})**.`,
        spokenReply: `Done. Switched to ${meta.label}.`,
        speakLang: "en",
        actions: [
          {
            type: "set_language",
            code: matchedLang,
            label: `Switched to ${meta.label} (${meta.nativeLabel})`,
          },
        ],
      };
    }
  }

  // Hospital / clinic / pharmacy search (English + Hinglish + Indic scripts): online queries go to real OSM lookup; offline opens map cleanly
  if (
    /(?:\b(?:hospitals?|clinics?|pharmac(?:y|ies)|medical cent(?:er|re)s?|aspatal|dawakhana)\b|अस्पताल|हॉस्पिटल|दवाखाना|क्लीनिक|হাসপাতাল|மருத்துவமனை|ఆసుపత్రి|रुग्णालय|હોસ્પિટલ|ಆಸ್ಪತ್ರೆ|ആശുപത്രി|ਹਸਪਤਾਲ|ہسپتال)/i.test(
      raw
    )
  ) {
    const isMapNavOnly = /\b(open|go to|show|launch)\s+(?:the\s+)?(?:care network|hospital map|clinic map|map)\b/i.test(lower);
    if (isMapNavOnly) {
      return {
        matched: true,
        reply: "Opening **Find Hospitals** map.",
        spokenReply: "Opening the Care Network Map.",
        actions: [{ type: "navigate", path: "/care-network", label: "Opened Care Network Map" }],
      };
    }
    if (input.offlineOnly) {
      return {
        matched: true,
        reply:
          "You are currently **offline**, so I cannot fetch live nearby hospital listings right now. I am opening the **Care Network Map**—once connected, type your city or tap GPS to see real nearby hospitals.",
        spokenReply:
          "You are offline right now. Opening the hospital map so you can search when connected.",
        actions: [{ type: "navigate", path: "/care-network", label: "Open Hospital Map" }],
      };
    }
    return { matched: false, reply: "", spokenReply: "", actions: [] };
  }

  // Navigation (instant & role-checked!)
  if (/\b(open|go to|show|take me|find)\b/i.test(lower)) {
    const navTable: Array<{ path: string; label: string; staffOnly?: boolean; words: string[] }> = [
      { path: "/health-card", label: "QR Health Card", words: ["qr", "health card", "my card", "hospital card", "show card"] },
      { path: "/travel-kit", label: "Emergency Card", words: ["emergency", "travel kit", "phrasebook", "offline card"] },
      { path: "/care-network", label: "Find Hospitals", words: ["care network", "map"] },
      { path: "/scheduling", label: "Appointments", words: ["appointment", "schedule", "calendar", "booking"] },
      { path: "/patients", label: "Patients", staffOnly: true, words: ["patient list", "patients", "directory"] },
      { path: "/clinical", label: "Medical Records", staffOnly: true, words: ["medical record", "records", "check-in"] },
      { path: "/legal", label: "Terms & Privacy", words: ["terms", "privacy", "policy"] },
      { path: "/profile", label: "My Profile", words: ["profile", "account", "settings", "my health", "delete account"] },
      { path: "/assistant", label: "Voice & Assistant", words: ["assistant", "translator", "voice chat"] },
      { path: "/", label: "Home", words: ["home", "dashboard", "streak", "analytics"] },
    ];
    for (const item of navTable) {
      if (item.words.some((w) => lower.includes(w))) {
        if (item.staffOnly && input.portal === "patient") {
          return {
            matched: true,
            reply:
              "For everyone's privacy, **Patients** and **Medical Records** are for verified hospitals and doctors only. Opening your **QR Health Card** instead!",
            spokenReply: "Opening your personal QR health card instead.",
            actions: [{ type: "navigate", path: "/health-card", label: "Opened QR Health Card" }],
          };
        }
        return {
          matched: true,
          reply: `Opening **${item.label}**.`,
          spokenReply: `Opening ${item.label}.`,
          actions: [{ type: "navigate", path: item.path, label: `Opened ${item.label}` }],
        };
      }
    }
  }

  // Instant offline translation check
  if (input.mode === "translate") {
    const tr = translateOffline(raw, input.targetLang);
    if (tr) {
      const meta = getLanguageMeta(input.targetLang);
      return {
        matched: true,
        reply: tr.text,
        spokenReply: tr.text,
        speakLang: input.targetLang,
        actions: [
          {
            type: "translation",
            originalText: raw,
            translatedText: tr.text,
            phoneticNote: tr.phonetic,
            sourceLang: input.preferredLanguage,
            targetLang: input.targetLang,
            targetLangLabel: `${meta.nativeLabel} · ${meta.label}`,
          },
        ],
      };
    }
  }

  // Offline general fallback when disconnected
  if (input.offlineOnly) {
    return {
      matched: true,
      reply:
        "You are currently **offline**. I can still open pages (QR Health Card, Emergency Card, Home Streak), read your saved blood group & allergies, switch languages, and translate common medical phrases instantly.",
      spokenReply:
        "You are offline right now. I can still open your QR health card, read your allergies, switch languages, or translate common medical phrases.",
      actions: [],
    };
  }

  return { matched: false, reply: "", spokenReply: "", actions: [] };
}
