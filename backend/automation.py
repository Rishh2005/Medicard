"""Deterministic voice & chat automation engine for MediCard.

Supports English, Hinglish/code-mixed speech, and all 22 scheduled Indian
languages (plus Spanish, French, German, Japanese) for emergencies,
role-checked navigation, language switching, health summary reads/updates,
support tickets, refund requests, reminders, inline translation, live voice,
and safe sign-out.
"""

from __future__ import annotations

import re
from typing import Any

from medical_kb import ALL_LANGUAGES, get_lang_meta

LANG_ALIASES: dict[str, str] = {}
for _lang in ALL_LANGUAGES:
    LANG_ALIASES[_lang["label"].lower()] = _lang["code"]
    LANG_ALIASES[_lang["nativeLabel"].lower()] = _lang["code"]

LANG_ALIASES.update({
    "hindi": "hi", "हिंदी": "hi", "हिन्दी": "hi", "hinglish": "hi",
    "bengali": "bn", "bangla": "bn", "বাংলা": "bn", "বাঙালি": "bn",
    "marathi": "mr", "मराठी": "mr",
    "tamil": "ta", "தமிழ்": "ta", "tamizh": "ta",
    "telugu": "te", "తెలుగు": "te",
    "gujarati": "gu", "ગુજરાતી": "gu",
    "kannada": "kn", "ಕನ್ನಡ": "kn", "kanada": "kn",
    "malayalam": "ml", "മലയാളം": "ml",
    "punjabi": "pa", "ਪੰਜਾਬੀ": "pa", "panjabi": "pa",
    "urdu": "ur", "اردو": "ur",
    "odia": "or", "oriya": "or", "ଓଡ଼ିଆ": "or",
    "assamese": "as", "অসমীয়া": "as", "asamiya": "as",
    "maithili": "mai", "मैथिली": "mai",
    "santali": "sat", "संताली": "sat", "ᱥᱟᱱᱛᱟᱲᱤ": "sat",
    "kashmiri": "ks", "کٲشُر": "ks", "कश्मीरी": "ks",
    "nepali": "ne", "नेपाली": "ne",
    "konkani": "kok", "कोंकणी": "kok",
    "sindhi": "sd", "سنڌي": "sd", "सिंधी": "sd",
    "dogri": "doi", "डोगरी": "doi",
    "manipuri": "mni", "meitei": "mni", "meiteilon": "mni", "মৈতৈলোন্": "mni",
    "bodo": "brx", "बड़ो": "brx", "बोड़ो": "brx",
    "sanskrit": "sa", "संस्कृत": "sa", "संस्कृतम्": "sa",
    "english": "en", "angrezi": "en", "अंग्रेजी": "en", "अंग्रेज़ी": "en",
    "spanish": "es", "french": "fr", "german": "de", "japanese": "ja",
})

ALLOWED_PATIENT_PATHS = {
    "/", "/profile", "/health-card", "/travel-kit", "/scheduling",
    "/care-network", "/assistant", "/voice", "/legal",
}
ALLOWED_STAFF_PATHS = ALLOWED_PATIENT_PATHS | {"/patients", "/clinical"}

EMERGENCY_RE = re.compile(
    r"(?:\b(?:chest pain|heart attack|can'?t breathe|cannot breathe|difficulty breathing|stroke|"
    r"heavy bleeding|severe bleeding|unconscious|call 112|call 108|call ambulance|ambulance|"
    r"seene mein dard|chhati mein dard|saans nahi aa rahi|dil ka daura|behosh|ambulance bulao|"
    r"buke byatha|nenju vali|chaati noppi|chhatit dukhat|hath dard|khoon beh raha)\b"
    r"|सीने में दर्द|छाती में दर्द|सांस नहीं आ रही|सांस लेने में तकलीफ|दिल का दौरा|एम्बुलेंस|बेहोश|खून बह रहा"
    r"|বুকে ব্যথা|শ্বাস নিতে কষ্ট|অ্যাম্বুলেন্স"
    r"|நெஞ்சு வலி|மூச்சு விட முடியவில்லை|ஆம்புலன்ஸ்"
    r"|ఛాతీ నొప్పి|శ్వాస తీసుకోవడం కష్టం|అంబులెన్స్"
    r"|छातीत दुखत|श्वास घ्यायला त्रास|रुग्णवाहिका"
    r"|છાતીમાં દુખાવો|શ્વાસ લેવામાં તકલીફ"
    r"|ಎದೆ ನೋವು|ಉಸಿರಾಡಲು ತೊಂದರೆ|ಆಂಬ್ಯುಲೆನ್ಸ್"
    r"|നെഞ്ചുവേദന|ശ്വസിക്കാൻ ബുദ്ധിമുട്ട്|ആംബുലൻസ്"
    r"|ਛਾਤੀ ਵਿੱਚ ਦਰਦ|ਸਾਹ ਨਹੀਂ ਆ ਰਿਹਾ|ਐਂਬੂਲੈਂਸ"
    r"|سینے میں درد|سانس نہیں آ رہی|ایمبولینس)",
    re.I,
)

EMERGENCY_NATIVE_REPLIES: dict[str, tuple[str, str]] = {
    "hi": (
        "आपात स्थिति में कृपया तुरंत **112** या **108** पर कॉल करें। शांत होकर बैठ जाएं और पास के किसी व्यक्ति को साथ रखें। नीचे **112** कॉल बटन दबाएं।",
        "आपात स्थिति में कृपया तुरंत 112 या 108 पर कॉल करें। शांत होकर बैठ जाएं और पास के किसी व्यक्ति को साथ रखें।",
    ),
    "bn": (
        "জরুরি অবস্থায় অনুগ্রহ করে অবিলম্বে **112** বা **108**-এ কল করুন। শান্ত হয়ে বসুন এবং কাছের কাউকে পাশে রাখুন।",
        "জরুরি অবস্থায় অনুগ্রহ করে অবিলম্বে 112 বা 108-এ কল করুন। শান্ত হয়ে বসুন।",
    ),
    "ta": (
        "அவசரநிலையில் உடனடியாக **112** அல்லது **108** எண்ணிற்கு அழைக்கவும். அமைதியாக உட்கார்ந்து அருகில் உள்ளவரின் உதவியை நாடவும்.",
        "அவசரநிலையில் உடனடியாக 112 அல்லது 108 எண்ணிற்கு அழைக்கவும்.",
    ),
    "te": (
        "అత్యవసర పరిస్థితిలో వెంటనే **112** లేదా **108**కు కాల్ చేయండి. ప్రశాంతంగా కూర్చుని దగ్గరలోని వారిని సహాయం అడగండి.",
        "అత్యవసర పరిస్థితిలో వెంటనే 112 లేదా 108కు కాల్ చేయండి.",
    ),
    "mr": (
        "आपत्कालीन परिस्थितीत कृपया लगेच **112** किंवा **108** वर कॉल करा. शांत बसा आणि जवळच्या व्यक्तीची मदत घ्या.",
        "आपत्कालीन परिस्थितीत कृपया लगेच 112 किंवा 108 वर कॉल करा.",
    ),
    "gu": (
        "કટોકટીમાં કૃપા કરીને તરત જ **112** અથવા **108** પર કૉલ કરો. શાંતિથી બેસો અને નજીકના કોઈની મદદ લો.",
        "કટોકટીમાં કૃપા કરીને તરત જ 112 અથવા 108 પર કૉલ કરો.",
    ),
    "kn": (
        "ತುರ್ತು ಪರಿಸ್ಥಿತಿಯಲ್ಲಿ ತಕ್ಷಣ **112** ಅಥವಾ **108**ಗೆ ಕರೆ ಮಾಡಿ. ಶಾಂತವಾಗಿ ಕುಳಿತು ಹತ್ತಿರದವರ ಸಹಾಯ ಪಡೆಯಿರಿ.",
        "ತುರ್ತು ಪರಿಸ್ಥಿತಿಯಲ್ಲಿ ತಕ್ಷಣ 112 ಅಥವಾ 108ಗೆ ಕರೆ ಮಾಡಿ.",
    ),
    "ml": (
        "അടിയന്തിര സാഹചര്യത്തിൽ ഉടൻ **112** അല്ലെങ്കിൽ **108**-ൽ വിളിക്കുക. ശാന്തമായി ഇരിക്കുക.",
        "അടിയന്തിര സാഹചര്യത്തിൽ ഉടൻ 112 അല്ലെങ്കിൽ 108-ൽ വിളിക്കുക.",
    ),
    "pa": (
        "ਐਮਰਜੈਂਸੀ ਵਿੱਚ ਕਿਰਪਾ ਕਰਕੇ ਤੁਰੰਤ **112** ਜਾਂ **108** ਤੇ ਕਾਲ ਕਰੋ। ਸ਼ਾਂਤ ਹੋ ਕੇ ਬੈਠ ਜਾਓ।",
        "ਐਮਰਜੈਂਸੀ ਵਿੱਚ ਕਿਰਪਾ ਕਰਕੇ ਤੁਰੰਤ 112 ਜਾਂ 108 ਤੇ ਕਾਲ ਕਰੋ।",
    ),
    "ur": (
        "ہنگامی صورتحال میں براہ کرم فوراً **112** یا **108** پر کال کریں۔ پرسکون ہو کر بیٹھ جائیں۔",
        "ہنگامی صورتحال میں براہ کرم فوراً 112 یا 108 پر کال کریں۔",
    ),
}

ROUTE_SPECS: list[dict[str, Any]] = [
    {"path": "/health-card", "label": "QR Health Card", "staffOnly": False,
     "keywords": [
         "qr health card", "health card", "my qr", "qr card", "hospital card", "show card",
         "क्यूआर कार्ड", "हेल्थ कार्ड", "मेरा कार्ड", "card dikhao", "qr dikhao",
     ]},
    {"path": "/travel-kit", "label": "Emergency Card", "staffOnly": False,
     "keywords": [
         "emergency card", "travel kit", "travel aid", "phrasebook", "offline card", "emergency page",
         "इमरजेंसी कार्ड", "आपातकालीन कार्ड", "emergency dikhao",
     ]},
    {"path": "/care-network", "label": "Find Hospitals", "staffOnly": False,
     "keywords": [
         "care network", "hospital map", "clinic map", "open map", "find hospitals",
         "हॉस्पिटल मैप", "अस्पताल नक्शा", "map dikhao", "hospital map dikhao",
     ]},
    {"path": "/scheduling", "label": "Appointments", "staffOnly": False,
     "keywords": [
         "appointment", "appointments", "schedule", "scheduling", "book visit", "calendar", "booking",
         "अपॉइंटमेंट", "मुलाकात", "booking dikhao",
     ]},
    {"path": "/patients", "label": "Patients Directory", "staffOnly": True,
     "keywords": ["patient list", "patient directory", "patients page", "all patients", "open patients", "patients"]},
    {"path": "/clinical", "label": "Medical Records", "staffOnly": True,
     "keywords": ["medical record", "medical records", "clinical", "check-in", "qr scan", "records page"]},
    {"path": "/legal", "label": "Terms & Privacy", "staffOnly": False,
     "keywords": ["terms", "privacy policy", "privacy", "legal", "नियम", "गोपनीयता"]},
    {"path": "/profile", "label": "My Health Profile", "staffOnly": False,
     "keywords": [
         "my profile", "my health", "health profile", "health survey", "settings", "account",
         "delete account", "profile", "प्रोफाइल", "मेरी सेहत", "profile dikhao",
     ]},
    {"path": "/assistant", "label": "Voice & Assistant", "staffOnly": False,
     "keywords": ["full assistant", "open assistant", "voice translator", "open translator", "voice chat"]},
    {"path": "/", "label": "Home", "staffOnly": False,
     "keywords": [
         "go home", "open home", "dashboard", "home page", "main screen", "streak", "analytics",
         "होम", "डैशबोर्ड", "घर जाओ",
     ]},
]


def detect_script_lang(text: str | None, preferred: str = "en") -> str:
    """Detect dominant Indic/Japanese script so TTS picks the matching voice."""
    s = text or ""
    if len(s) < 2:
        return preferred
    counts = [
        ("deva", len(re.findall(r"[\u0900-\u097F]", s))),
        ("beng", len(re.findall(r"[\u0980-\u09FF]", s))),
        ("guru", len(re.findall(r"[\u0A00-\u0A7F]", s))),
        ("gujr", len(re.findall(r"[\u0A80-\u0AFF]", s))),
        ("orya", len(re.findall(r"[\u0B00-\u0B7F]", s))),
        ("taml", len(re.findall(r"[\u0B80-\u0BFF]", s))),
        ("telu", len(re.findall(r"[\u0C00-\u0C7F]", s))),
        ("knda", len(re.findall(r"[\u0C80-\u0CFF]", s))),
        ("mlym", len(re.findall(r"[\u0D00-\u0D7F]", s))),
        ("olck", len(re.findall(r"[\u1C50-\u1C7F]", s))),
        ("mtei", len(re.findall(r"[\uABC0-\uABFF]", s))),
        ("arab", len(re.findall(r"[\u0600-\u06FF\u0750-\u077F]", s))),
        ("jpan", len(re.findall(r"[\u3040-\u30FF\u4E00-\u9FFF]", s))),
    ]
    counts.sort(key=lambda x: x[1], reverse=True)
    script, cnt = counts[0]
    if cnt < 2:
        return preferred
    mapping = {
        "deva": preferred if preferred in ("hi", "mr", "ne", "mai", "kok", "doi", "brx", "sa") else ("mr" if re.search(r"[ळ]|आहे|नाही|माझे", s) else "hi"),
        "beng": preferred if preferred in ("bn", "as", "mni") else ("as" if re.search(r"[ৰৱ]", s) else "bn"),
        "guru": "pa",
        "gujr": "gu",
        "orya": "or",
        "taml": "ta",
        "telu": "te",
        "knda": "kn",
        "mlym": "ml",
        "olck": "sat",
        "mtei": "mni",
        "arab": preferred if preferred in ("ur", "ks", "sd") else "ur",
        "jpan": "ja",
    }
    return mapping.get(script, preferred)


def match_language_from_text(text: str) -> str | None:
    lower = (text or "").lower()
    for key in sorted(LANG_ALIASES.keys(), key=len, reverse=True):
        if len(key) <= 2:
            continue
        if key in lower:
            return LANG_ALIASES[key]
    return None


def extract_translate_intent(raw: str, default_target: str) -> dict[str, str] | None:
    trimmed = (raw or "").strip()
    quoted = re.search(
        r'(?:translate|say|convert|speak)\s+["\'“”](.+?)["\'“”]\s+(?:to|in|into)\s+([a-zA-Z\u0600-\u0DFF\u1C50-\u1C7F\uABC0-\uABFF\s]+)',
        trimmed, re.I,
    )
    if quoted:
        target = match_language_from_text(quoted.group(2)) or default_target
        return {"textToTranslate": quoted.group(1).strip(), "targetLang": target}

    plain = re.search(
        r"(?:translate|how (?:do|to) (?:i |you )?say)\s+(.+?)\s+(?:to|in|into)\s+([a-zA-Z\u0600-\u0DFF\u1C50-\u1C7F\uABC0-\uABFF\s]+)\??$",
        trimmed, re.I,
    )
    if plain:
        target = match_language_from_text(plain.group(2)) or default_target
        cleaned = re.sub(r'^["\'“”]|["\'“”]$', "", plain.group(1)).strip()
        if cleaned:
            return {"textToTranslate": cleaned, "targetLang": target}

    hinglish = re.search(
        r"^(.+?)\s+(?:ko|को)\s+([a-zA-Z\u0600-\u0DFF\s]+?)\s+(?:mein|me|में)\s+(?:translate|anuvad|anuvadh|batao|bolo|अनुवाद|बताओ|बोलो)",
        trimmed, re.I,
    )
    if hinglish:
        target = match_language_from_text(hinglish.group(2)) or default_target
        cleaned = re.sub(r'^["\'“”]|["\'“”]$', "", hinglish.group(1)).strip()
        if cleaned:
            return {"textToTranslate": cleaned, "targetLang": target}

    return None


def check_safe_action(portal: str, action: dict[str, Any]) -> dict[str, Any] | None:
    atype = action.get("type")
    if atype == "navigate":
        base = str(action.get("path") or "").split("?")[0]
        allowed = ALLOWED_PATIENT_PATHS if portal == "patient" else ALLOWED_STAFF_PATHS
        return action if base in allowed else None
    if atype == "set_language":
        code = str(action.get("code") or "")
        return action if any(l["code"] == code for l in ALL_LANGUAGES) else None
    return action


def run_deterministic_automation(
    message: str,
    portal: str = "patient",
    preferred_language: str = "en",
    target_language: str = "hi",
    health: dict[str, Any] | None = None,
) -> dict[str, Any]:
    raw = (message or "").strip()
    lower = raw.lower()
    h = health or {}
    detected_lang = detect_script_lang(raw, preferred_language)

    # 1. Emergency detection (highest priority, English + Hinglish + Indic scripts)
    if EMERGENCY_RE.search(raw):
        native_pair = EMERGENCY_NATIVE_REPLIES.get(detected_lang)
        if not native_pair and re.search(r"\b(seene mein|chhati mein|saans nahi|dil ka daura|behosh|ambulance bulao)\b", lower):
            native_pair = EMERGENCY_NATIVE_REPLIES.get("hi")
            detected_lang = "hi"
        if native_pair:
            reply_text, spoken_text = native_pair
            speak_lang = detected_lang
        else:
            reply_text = (
                "If this is an emergency, please call **112** or **108** right away (or **911** in the US/Canada). "
                "Sit down safely and ask someone nearby to stay with you. Tap below to call **112** immediately."
            )
            spoken_text = (
                "If this is an emergency, please call 112 or 108 right away. "
                "Sit down safely and stay with someone. I placed a quick call button on your screen."
            )
            speak_lang = "en"
        return {
            "handled": True,
            "reply": reply_text,
            "spokenReply": spoken_text,
            "speakLang": speak_lang,
            "actions": [
                {"type": "call_emergency", "number": "112", "requiresConfirm": True, "label": "Call Emergency 112"},
                {"type": "navigate", "path": "/health-card", "label": "Open QR Health Card"},
            ],
        }

    # 2. Sign out
    if re.search(r"\b(sign ?out|log ?out|logout)\b|लॉग आउट|साइन आउट", lower):
        return {
            "handled": True,
            "reply": "I can sign you out safely. Tap **Confirm** below whenever you are ready.",
            "spokenReply": "Tap confirm on your screen if you want to sign out.",
            "actions": [{"type": "sign_out", "requiresConfirm": True, "label": "Sign Out"}],
        }

    # 3. Reminder automation (English + Hinglish + Hindi)
    rem_match = re.search(
        r"\b(?:remind me to|set a reminder (?:to|for)|create a reminder (?:to|for)|add reminder (?:to|for))\s+(.+)$",
        raw, re.I,
    )
    if rem_match:
        body = rem_match.group(1).strip(" .")
        due_text = "Today"
        time_match = re.search(
            r"\b(?:at|by|on|tomorrow(?:\s+at)?)\s+([0-9]{1,2}(?::[0-9]{2})?\s*(?:am|pm)?|morning|afternoon|evening|night|tomorrow(?:\s+[a-z]+)?)\b",
            body, re.I,
        )
        if time_match:
            due_text = time_match.group(0).strip()
            title = body[: time_match.start()].strip(" ,.") or body
        else:
            title = body
        title = title[:140]
        kind = "medicine"
        if re.search(r"doctor|visit|appointment|checkup|clinic|hospital", title, re.I):
            kind = "appointment"
        elif re.search(r"water|hydrat|drink", title, re.I):
            kind = "water"
        return {
            "handled": True,
            "reply": f'I prepared a **{kind} reminder**: **"{title}"** ({due_text}). Tap **Confirm** below to save it.',
            "spokenReply": f"Tap confirm to save your reminder for {title}, {due_text}.",
            "actions": [
                {
                    "type": "create_reminder",
                    "title": title,
                    "dueText": due_text,
                    "kind": kind,
                    "requiresConfirm": True,
                    "label": f"Save Reminder: {title}",
                }
            ],
        }

    hinglish_rem = re.search(
        r"(?:(.+?)\s+(?:ki\s+)?(?:yaad dila(?:na|o|do)|reminder lagao)|(.+?)\s+(?:याद दिलाना|याद दिलाओ|रिमाइंडर लगाओ))",
        raw, re.I,
    )
    if hinglish_rem:
        body = (hinglish_rem.group(1) or hinglish_rem.group(2) or "").strip(" .,।")
        if body:
            time_match = re.search(
                r"((?:subah|dopahar|shaam|raat|kal|सुबह|दोपहर|शाम|रात|कल)\s*[0-9]{0,2}(?::[0-9]{2})?\s*(?:baje|बजे|am|pm)?|[0-9]{1,2}(?::[0-9]{2})?\s*(?:baje|बजे|am|pm))",
                body, re.I,
            )
            due_text = time_match.group(0).strip() if time_match else "Today"
            title = (body.replace(time_match.group(0), "").strip(" ,.-") if time_match else body) or body
            title = re.sub(r"\b(?:mujhe|muze|मुझे)\b", "", title, flags=re.I).strip() or body
            title = title[:140]
            kind = "water" if re.search(r"paani|water|पानी", body, re.I) else (
                "appointment" if re.search(r"doctor|visit|appointment|डॉक्टर", body, re.I) else "medicine"
            )
            return {
                "handled": True,
                "reply": f'रिमाइंडर तैयार है — **"{title}"** ({due_text}). सेव करने के लिए नीचे **Confirm** दबाएं।',
                "spokenReply": f"{title} का रिमाइंडर सेव करने के लिए नीचे कन्फर्म दबाएं।",
                "speakLang": "hi",
                "actions": [
                    {
                        "type": "create_reminder",
                        "title": title,
                        "dueText": due_text,
                        "kind": kind,
                        "requiresConfirm": True,
                        "label": f"Save Reminder: {title}",
                    }
                ],
            }

    # 4. Language switch (English + Hinglish + Indic scripts)
    wants_lang_switch = (
        (re.search(r"\b(switch|change|set|speak|use)\b.*\b(language|to|in)\b", lower) and "translate" not in lower)
        or (re.search(r"\b(mein|me|la|lo|te)\s+(bolo|bol|baat|batao|badlo|pesu|maatlaadu|change|karo)\b", lower) and "translate" not in lower)
        or bool(re.search(r"(में बदल|में बोल|भाषा बदल|தமிழுக்கு மாற்று|తెలుగులో మార్చు|বাংলায় বদলাও)", raw))
        or bool(re.match(r"^(hindi|tamil|telugu|bengali|bangla|marathi|gujarati|kannada|malayalam|punjabi|urdu|odia|assamese|nepali|english|spanish|french|german|japanese)$", lower))
    )
    if wants_lang_switch:
        matched_lang = match_language_from_text(raw)
        if matched_lang:
            meta = get_lang_meta(matched_lang)
            return {
                "handled": True,
                "reply": f"Done! I switched your language to **{meta['label']} ({meta['nativeLabel']})**.",
                "spokenReply": f"Done. Your language is now set to {meta['label']}.",
                "speakLang": "en",
                "actions": [
                    {
                        "type": "set_language",
                        "code": matched_lang,
                        "label": f"Switched to {meta['label']} ({meta['nativeLabel']})",
                    }
                ],
            }

    # 5. Health updates (must run BEFORE read intent!)
    bg_match = re.search(
        r"\b(?:set|update|change|my)\s+(?:my\s+)?blood\s*(?:group|type)\s+(?:to|is)\s+(AB[+-]|A[+-]|B[+-]|O[+-])(?!\w)",
        raw, re.I,
    )
    if bg_match:
        bg = bg_match.group(1).upper()
        return {
            "handled": True,
            "reply": f"Ready to update your blood group to **{bg}**. Tap **Confirm** below to save it.",
            "spokenReply": f"Tap confirm to save your blood group as {bg}.",
            "actions": [
                {
                    "type": "update_health",
                    "field": "bloodGroup",
                    "value": bg,
                    "requiresConfirm": True,
                    "label": f"Save Blood Group: {bg}",
                }
            ],
        }

    allergy_match = re.search(
        r"\b(?:add|set|update)\s+(?:my\s+)?allerg(?:y|ies)\s+(?:to|as|is)\s+([^.,!?]{2,80})",
        raw, re.I,
    )
    if allergy_match:
        val = allergy_match.group(1).strip()
        return {
            "handled": True,
            "reply": f"Ready to save **{val}** under your allergies. Tap **Confirm** below.",
            "spokenReply": f"Tap confirm to add {val} to your allergies.",
            "actions": [
                {
                    "type": "update_health",
                    "field": "allergies",
                    "value": val,
                    "requiresConfirm": True,
                    "label": f"Save Allergy: {val}",
                }
            ],
        }

    med_match = re.search(
        r"\b(?:add|set|update)\s+(?:my\s+)?(?:medicine|medication)s?\s+(?:to|as|is)\s+([^.,!?]{2,100})",
        raw, re.I,
    )
    if med_match:
        val = med_match.group(1).strip()
        return {
            "handled": True,
            "reply": f"Ready to save **{val}** under your daily medicines. Tap **Confirm** below.",
            "spokenReply": f"Tap confirm to save {val} to your daily medicines.",
            "actions": [
                {
                    "type": "update_health",
                    "field": "currentMedications",
                    "value": val,
                    "requiresConfirm": True,
                    "label": f"Save Medicine: {val}",
                }
            ],
        }

    # 6. Read own health summary aloud (English + Hinglish + Hindi)
    if re.search(
        r"(?:\b(?:my blood group|blood type|mera blood group|my allerg(?:y|ies)|meri allergy|my medicine(?:s)?|meri dawa|my medication(?:s)?|my emergency contact|read my health|health summary)\b"
        r"|मेरा ब्लड ग्रुप|मेरी एलर्जी|मेरी दवा|मेरा स्वास्थ्य|রক্তের গ্রুপ|என் இரத்த வகை|నా బ్లడ్ గ్రూప్)",
        raw, re.I,
    ):
        parts: list[str] = []
        if re.search(r"blood|ब्लड|রক্ত|இரத்த|బ్లడ్", raw, re.I):
            parts.append(f"Your blood group is {h['bloodGroup']}." if h.get("bloodGroup") else "No blood group saved yet.")
        elif re.search(r"allerg|एलर्जी|অ্যালার্জি|ஒவ்வாமை|అలర్జీ", raw, re.I):
            parts.append(f"Your listed allergies are: {h['allergies']}." if h.get("allergies") else "No allergies listed.")
        elif re.search(r"medicine|medication|dawa|दवा|ওষুধ|மருந்து|మందు", raw, re.I):
            parts.append(f"Your daily medicines are: {h['currentMedications']}." if h.get("currentMedications") else "No daily medicines listed.")
        elif "emergency contact" in lower:
            if h.get("emergencyContactName"):
                phone_s = f" at {h['emergencyContactPhone']}" if h.get("emergencyContactPhone") else ""
                parts.append(f"Your emergency contact is {h['emergencyContactName']}{phone_s}.")
            else:
                parts.append("No emergency contact added yet.")
        else:
            parts.append(f"Blood group: {h.get('bloodGroup') or 'not added'}.")
            parts.append(f"Allergies: {h.get('allergies') or 'none listed'}.")
            parts.append(f"Medicines: {h.get('currentMedications') or 'none listed'}.")
            if h.get("emergencyContactName"):
                parts.append(f"Emergency contact: {h['emergencyContactName']}.")
        text = " ".join(parts)
        return {
            "handled": True,
            "reply": text,
            "spokenReply": text,
            "actions": [{"type": "read_health_summary", "label": "Health Summary"}],
        }

    # 7. Refund request
    refund_match = re.search(r"\brefund\b.*?(?:₹|rs\.?|inr|\$|usd)?\s*(\d+(?:\.\d{1,2})?)", raw, re.I)
    if refund_match:
        amount = float(refund_match.group(1))
        currency = "USD" if re.search(r"\$|\busd\b", raw, re.I) else "INR"
        ref_match = re.search(r"\b((?:INV|ORD|REF|RCPT|BILL)[- ]?\d[\w-]*|#\w+)\b", raw, re.I)
        reference_id = ref_match.group(1).upper().replace(" ", "-") if ref_match else "PENDING-REF"
        return {
            "handled": True,
            "reply": f"I prepared a refund request for **{currency} {amount:g}** (reference **{reference_id}**). Tap **Confirm** below to submit it.",
            "spokenReply": f"I prepared a refund request for {amount:g} {currency}. Tap confirm to submit it.",
            "actions": [
                {
                    "type": "create_refund",
                    "referenceId": reference_id,
                    "amount": amount,
                    "currency": currency,
                    "reason": raw[:200],
                    "requiresConfirm": True,
                    "label": f"Submit Refund: {currency} {amount:g}",
                }
            ],
        }

    # 8. Support / help request ticket
    if re.search(r"\b(create|open|send|raise|file)\s+(a\s+)?(support|help)\s+(request|ticket)\b", lower):
        subject = re.sub(r"^.*?(?:request|ticket)\s*(?:for|about|:)?\s*", "", raw, flags=re.I).strip()[:120] or "General help request"
        return {
            "handled": True,
            "reply": f'I prepared a help request: **"{subject}"**. Tap **Confirm** below to send it to our care team.',
            "spokenReply": f"I prepared your help request for {subject}. Tap confirm to send it.",
            "actions": [
                {
                    "type": "create_ticket",
                    "subject": subject,
                    "description": raw[:400],
                    "requiresConfirm": True,
                    "label": "Send Help Request",
                }
            ],
        }

    # 9. Navigation commands (strictly role-checked! English + Hinglish + Hindi)
    if re.search(r"\b(open|go to|show|take me|navigate|find|bring up|launch|visit|book|dikhao|kholo)\b|खोलो|दिखाओ|जाओ", raw, re.I):
        for spec in ROUTE_SPECS:
            if any(kw in lower for kw in spec["keywords"]):
                if spec["staffOnly"] and portal == "patient":
                    return {
                        "handled": True,
                        "reply": (
                            "For everyone's privacy, **Patients Directory** and **Medical Records** are available only "
                            "to verified hospitals and doctors. Opening your **QR Health Card** instead!"
                        ),
                        "spokenReply": "That page is only for verified hospitals and doctors. Opening your personal QR health card instead.",
                        "actions": [{"type": "navigate", "path": "/health-card", "label": "Opened QR Health Card"}],
                    }
                return {
                    "handled": True,
                    "reply": f"Opening **{spec['label']}** for you now.",
                    "spokenReply": f"Opening {spec['label']}.",
                    "actions": [{"type": "navigate", "path": spec["path"], "label": f"Opened {spec['label']}"}],
                }

    # 10. Start live voice mode
    if re.search(r"\b(live voice|voice call|talk live|start talking|call mode)\b|लाइव बात|बोलकर बात", raw, re.I):
        return {
            "handled": True,
            "reply": "Starting **Live Talking Mode**. Speak naturally whenever the blue ring pulses.",
            "spokenReply": "Live talking mode is ready. How can I help you?",
            "actions": [{"type": "open_live_voice", "label": "Live Voice Active"}],
        }

    return {"handled": False, "reply": "", "spokenReply": "", "actions": []}
