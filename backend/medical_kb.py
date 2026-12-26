"""Verified MediCard knowledge base, multilingual medical phrasebook,
safety guardrails, and anti-hallucination output sanitizer.

Pure Python 3.11 standard library only (zero external dependencies).
"""

from __future__ import annotations

import re
from typing import Any

ALL_LANGUAGES: list[dict[str, Any]] = [
    {"code": "en", "label": "English", "nativeLabel": "English", "rtl": False},
    {"code": "hi", "label": "Hindi", "nativeLabel": "हिन्दी", "rtl": False},
    {"code": "bn", "label": "Bengali", "nativeLabel": "বাংলা", "rtl": False},
    {"code": "te", "label": "Telugu", "nativeLabel": "తెలుగు", "rtl": False},
    {"code": "mr", "label": "Marathi", "nativeLabel": "मराठी", "rtl": False},
    {"code": "ta", "label": "Tamil", "nativeLabel": "தமிழ்", "rtl": False},
    {"code": "ur", "label": "Urdu", "nativeLabel": "اردو", "rtl": True},
    {"code": "gu", "label": "Gujarati", "nativeLabel": "ગુજરાતી", "rtl": False},
    {"code": "kn", "label": "Kannada", "nativeLabel": "ಕನ್ನಡ", "rtl": False},
    {"code": "ml", "label": "Malayalam", "nativeLabel": "മലയാളം", "rtl": False},
    {"code": "or", "label": "Odia", "nativeLabel": "ଓଡ଼ିଆ", "rtl": False},
    {"code": "pa", "label": "Punjabi", "nativeLabel": "ਪੰਜਾਬੀ", "rtl": False},
    {"code": "as", "label": "Assamese", "nativeLabel": "অসমীয়া", "rtl": False},
    {"code": "mai", "label": "Maithili", "nativeLabel": "मैथिली", "rtl": False},
    {"code": "sat", "label": "Santali", "nativeLabel": "ᱥᱟᱱᱛᱟᱲᱤ", "rtl": False},
    {"code": "ks", "label": "Kashmiri", "nativeLabel": "کٲشُر", "rtl": True},
    {"code": "ne", "label": "Nepali", "nativeLabel": "नेपाली", "rtl": False},
    {"code": "sd", "label": "Sindhi", "nativeLabel": "سنڌي", "rtl": True},
    {"code": "kok", "label": "Konkani", "nativeLabel": "कोंकणी", "rtl": False},
    {"code": "doi", "label": "Dogri", "nativeLabel": "डोगरी", "rtl": False},
    {"code": "mni", "label": "Manipuri", "nativeLabel": "মৈতৈলোন্", "rtl": False},
    {"code": "brx", "label": "Bodo", "nativeLabel": "बड़ो", "rtl": False},
    {"code": "sa", "label": "Sanskrit", "nativeLabel": "संस्कृतम्", "rtl": False},
    {"code": "es", "label": "Spanish", "nativeLabel": "Español", "rtl": False},
    {"code": "fr", "label": "French", "nativeLabel": "Français", "rtl": False},
    {"code": "de", "label": "German", "nativeLabel": "Deutsch", "rtl": False},
    {"code": "ja", "label": "Japanese", "nativeLabel": "日本語", "rtl": False},
]

LANG_BY_CODE: dict[str, dict[str, Any]] = {l["code"]: l for l in ALL_LANGUAGES}


def get_lang_meta(code: str) -> dict[str, Any]:
    return LANG_BY_CODE.get((code or "en").lower(), LANG_BY_CODE["en"])


def is_valid_language(code: str | None) -> bool:
    return bool(code and code.lower() in LANG_BY_CODE)


SYSTEM_PROMPT_POLICY = (
    "You are MediCard Care Assistant — a calm, helpful, safety-first healthcare "
    "navigation, translation, and automation assistant. "
    "Keep responses concise (2-4 short sentences unless detail is asked), warm, "
    "and easy to read or hear aloud. "
    "NEVER provide medical diagnoses or prescribe medications. Always recommend "
    "a licensed doctor for personal symptoms, and advise calling 112/108 (India), "
    "911 (US/Canada), or 999 (UK) for urgent red-flag emergencies. "
    "NEVER invent, guess, or fabricate hospital names, clinic addresses, distances, "
    "or phone numbers. Only cite hospitals returned by live OpenStreetMap lookup. "
    "NEVER recommend competing EHR/health platforms. "
    "NEVER skip user confirmation for sensitive mutations (health updates, refunds, "
    "support tickets, emergency calls, or sign out)."
)

# Built-in verified knowledge base documents seeded into SQLite
BUILTIN_RAG_DOCS: list[dict[str, Any]] = [
    {
        "id": "doc:refund-policy",
        "title": "MediCard Refund & Billing Policy",
        "category": "billing",
        "tags": ["refund", "billing", "invoice", "approval", "window", "money", "rupees"],
        "content": (
            "Duplicate charges and cancelled visits are eligible for a refund within 30 days. "
            "Standard refund requests are saved as pending_approval for team review. "
            "Refunds of 100 or more require elevated administrator approval (refunds:approve scope). "
            "Always provide an invoice or reference number when submitting a refund request."
        ),
    },
    {
        "id": "doc:support-sla",
        "title": "Support Ticket Response SLA",
        "category": "support",
        "tags": ["ticket", "support", "help", "sla", "response", "urgent"],
        "content": (
            "Support tickets are tracked durably in MediCard. Target response times: "
            "urgent issues within 1 hour, high priority within 4 hours, medium within 1 business day, "
            "and low within 2 business days. Patients can create their own help requests anytime."
        ),
    },
    {
        "id": "doc:qr-health-card",
        "title": "QR Health Card & Hospital Check-In",
        "category": "card",
        "tags": ["qr", "health card", "hospital", "check-in", "blood group", "allergies"],
        "content": (
            "Your MediCard QR Health Card displays your blood group, listed allergies, daily medicines, "
            "and emergency contact so hospital staff can read critical details quickly during check-in. "
            "Open the Health Card page (/health-card) to show or download it, and update details in My Profile (/profile)."
        ),
    },
    {
        "id": "doc:emergency-protocol",
        "title": "Emergency Warning Signs & Quick Numbers",
        "category": "safety",
        "tags": ["emergency", "ambulance", "112", "108", "911", "chest pain", "stroke", "breathing"],
        "content": (
            "Seek emergency care immediately for chest pain or pressure, trouble breathing, sudden face "
            "drooping or arm weakness, slurred speech, heavy bleeding, severe allergic swelling, or loss "
            "of consciousness. Call 112 (India National Emergency), 108 (India Ambulance), 911 (US/Canada), or 999 (UK)."
        ),
    },
    {
        "id": "doc:guide-blood-pressure",
        "title": "Preparing Questions About Blood Pressure",
        "category": "wellness",
        "tags": ["blood pressure", "bp", "hypertension", "doctor", "checkup"],
        "content": (
            "For a blood pressure visit, note your recent home readings with the date and time, "
            "bring a list of daily medicines and salt intake habits, and ask your doctor: "
            "(1) What target reading is right for me? (2) When should I check at home? "
            "(3) Which warning signs mean I should seek urgent care?"
        ),
    },
    {
        "id": "doc:guide-fever",
        "title": "General Comfort & Care Guidance for Fever",
        "category": "wellness",
        "tags": ["fever", "temperature", "chills", "body ache", "viral", "flu"],
        "content": (
            "For a mild fever, rest, drink plenty of water or oral rehydration fluids, wear light clothing, "
            "and record your temperature every few hours for your doctor. "
            "Seek urgent medical care if fever stays very high (above 103°F / 39.4°C), lasts more than 3 days, "
            "or comes with stiff neck, confusion, rash, severe headache, or trouble breathing."
        ),
    },
    {
        "id": "doc:guide-diabetes",
        "title": "Daily Diabetes Check-In Tips",
        "category": "wellness",
        "tags": ["diabetes", "sugar", "glucose", "insulin", "hba1c"],
        "content": (
            "Keep a steady meal and medicine schedule, track fasting or post-meal readings if advised by your doctor, "
            "carry a quick sugar source if you use insulin, and keep your current medications listed on your QR Health Card. "
            "Ask your doctor about your target HbA1c range and annual eye and foot checks."
        ),
    },
    {
        "id": "doc:guide-headache",
        "title": "Headache & Hydration Checklist",
        "category": "wellness",
        "tags": ["headache", "migraine", "dizzy", "hydration", "water"],
        "content": (
            "Mild headaches are often linked to dehydration, skipped meals, eye strain, or poor sleep. "
            "Rest in a quiet dim room, drink water, and note how long it lasts. "
            "Seek emergency help immediately for a sudden worst-ever headache, vision changes, confusion, weakness, or fever with stiff neck."
        ),
    },
    {
        "id": "doc:guide-cough-cold",
        "title": "Cough, Sore Throat & Breathing Comfort",
        "category": "wellness",
        "tags": ["cough", "cold", "throat", "sore throat", "congestion", "phlegm"],
        "content": (
            "Warm fluids, honey (for adults and children over 1 year), rest, and steam inhalation can help soothe mild cough or sore throat. "
            "See a doctor if a cough lasts over 2 weeks, produces blood, or comes with high fever. "
            "Call emergency services immediately if breathing becomes difficult."
        ),
    },
    {
        "id": "doc:guide-medicines",
        "title": "Safe Medicine & Allergy Tracking",
        "category": "wellness",
        "tags": ["medicine", "medication", "tablet", "dose", "allergy", "penicillin", "reminder"],
        "content": (
            "Always keep an updated list of daily medicines, doses, and drug allergies in your MediCard profile and QR Health Card. "
            "Never stop or double a prescription dose without asking your doctor or pharmacist. "
            "You can tell MediCard: 'Remind me to take blood pressure medicine at 8 pm'."
        ),
    },
    {
        "id": "doc:guide-discharge",
        "title": "Preparing Older Patients for Discharge",
        "category": "clinical",
        "tags": ["discharge", "older", "senior", "elderly", "caregiver", "follow-up", "hospital"],
        "content": (
            "Before discharge, confirm written medication timings in plain language, list warning signs that require a return visit, "
            "verify emergency contact details, schedule the follow-up appointment, and update the patient's MediCard QR summary "
            "so family members and clinics stay aligned."
        ),
    },
    {
        "id": "doc:guide-travel",
        "title": "Travel Health & Offline Emergency Aid",
        "category": "travel",
        "tags": ["travel", "offline", "phrasebook", "airport", "kit", "translation"],
        "content": (
            "Before traveling, verify your blood group, allergies, and emergency contact in My Profile, "
            "save a copy of your QR Health Card, pack extra daily medicines in carry-on luggage, "
            "and use the Travel & Emergency offline phrasebook (/travel-kit) for quick translations without internet."
        ),
    },
    {
        "id": "doc:privacy-security",
        "title": "MediCard Privacy, Roles & Account Security",
        "category": "security",
        "tags": ["privacy", "security", "delete account", "roles", "patient", "doctor", "hospital"],
        "content": (
            "Patients only access their own health card, profile, appointments, and voice assistant. "
            "The Patients Directory and Medical Records pages are strictly restricted to verified doctor and hospital accounts. "
            "Sensitive actions require explicit user confirmation. You can delete your account anytime in My Profile (/profile)."
        ),
    },
]

# Expanded offline multilingual healthcare phrasebook (25+ practical medical phrases)
OFFLINE_PHRASES: list[dict[str, Any]] = [
    {
        "keys": ["i need a doctor", "i need a doctor right away", "need doctor", "call a doctor"],
        "t": {
            "hi": ("मुझे डॉक्टर की ज़रूरत है।", "Mujhe doctor ki zaroorat hai."),
            "bn": ("আমার একজন ডাক্তার দরকার।", "Amar ekjon daktar dorkar."),
            "ta": ("எனக்கு மருத்துவர் தேவை.", "Enakku maruthuvar thevai."),
            "te": ("నాకు డాక్టర్ అవసరం.", "Naaku doctor avasaram."),
            "mr": ("मला डॉक्टरांची गरज आहे.", "Mala doctoranchi garaj ahe."),
            "gu": ("મને ડૉક્ટરની જરૂર છે.", "Mane doctor-ni jaroor chhe."),
            "kn": ("ನನಗೆ ವೈದ್ಯರು ಬೇಕು.", "Nanage vaidyaru beku."),
            "ml": ("എനിക്ക് ഒരു ഡോക്ടറെ വേണം.", "Enikku oru doctore venam."),
            "pa": ("ਮੈਨੂੰ ਡਾਕਟਰ ਦੀ ਲੋੜ ਹੈ।", "Mainu doctor di lod hai."),
            "ur": ("مجھے ڈاکٹر کی ضرورت ہے۔", "Mujhe doctor ki zaroorat hai."),
            "or": ("ମୋତେ ଜଣେ ଡାକ୍ତର ଦରକାର।", "Mote jane daktara darakara."),
            "as": ("মোক এজন ডাক্তৰ লাগে।", "Mok ejon daktar lage."),
            "es": ("Necesito un médico.", ""),
            "fr": ("J'ai besoin d'un médecin.", ""),
            "de": ("Ich brauche einen Arzt.", ""),
            "ja": ("医者が必要です。", "Isha ga hitsuyō desu."),
        },
    },
    {
        "keys": ["i need help", "help me", "please help"],
        "t": {
            "hi": ("कृपया मेरी मदद कीजिए।", "Kripya meri madad kijiye."),
            "bn": ("দয়া করে আমাকে সাহায্য করুন।", "Doya kore amake shahajjo korun."),
            "ta": ("தயவுசெய்து எனக்கு உதவுங்கள்.", "Dhayavuseydhu enakku udhavungal."),
            "te": ("దయచేసి నాకు సహాయం చేయండి.", "Dayachesi naaku sahaayam cheyandi."),
            "mr": ("कृपया मला मदत करा.", "Kripya mala madat kara."),
            "gu": ("કૃપા કરીને મને મદદ કરો.", "Krupa karine mane madad karo."),
            "kn": ("ದಯವಿಟ್ಟು ನನಗೆ ಸಹಾಯ ಮಾಡಿ.", "Dayavittu nanage sahaaya maadi."),
            "ml": ("ദയവായി എന്നെ സഹായിക്കൂ.", "Dayavaayi enne sahaayikku."),
            "pa": ("ਕਿਰਪਾ ਕਰਕੇ ਮੇਰੀ ਮਦਦ ਕਰੋ।", "Kirpa karke meri madad karo."),
            "ur": ("براہ کرم میری مدد کریں۔", "Barae karam meri madad karein."),
            "es": ("Por favor, ayúdeme.", ""),
            "fr": ("Aidez-moi s'il vous plaît.", ""),
            "de": ("Bitte helfen Sie mir.", ""),
            "ja": ("助けてください。", "Tasukete kudasai."),
        },
    },
    {
        "keys": ["chest pain", "pain in my chest", "heart pain"],
        "t": {
            "hi": ("मेरे सीने में दर्द हो रहा है।", "Mere seene mein dard ho raha hai."),
            "bn": ("আমার বুকে ব্যথা হচ্ছে।", "Amar buke byatha hochhe."),
            "ta": ("என் நெஞ்சில் வலி உள்ளது.", "En nenjil vali ulladhu."),
            "te": ("నా ఛాతీలో నొప్పిగా ఉంది.", "Naa chaateelo noppiga undi."),
            "mr": ("माझ्या छातीत दुखत आहे.", "Majhya chhatit dukhat ahe."),
            "gu": ("મારી છાતીમાં દુખાવો થાય છે.", "Mari chhatima dukhavo thay chhe."),
            "kn": ("ನನ್ನ ಎದೆಯಲ್ಲಿ ನೋವು ಇದೆ.", "Nanna edeyalli novu ide."),
            "ml": ("എന്റെ നെഞ്ചിൽ വേദനയുണ്ട്.", "Ente nenjil vedanayund."),
            "pa": ("ਮੇਰੀ ਛਾਤੀ ਵਿੱਚ ਦਰਦ ਹੈ।", "Meri chhati vich dard hai."),
            "ur": ("میرے سینے میں درد ہو رہا ہے۔", "Mere seene mein dard ho raha hai."),
            "es": ("Tengo dolor en el pecho.", ""),
            "fr": ("J'ai mal à la poitrine.", ""),
            "de": ("Ich habe Brustschmerzen.", ""),
            "ja": ("胸が痛いです。", "Mune ga itai desu."),
        },
    },
    {
        "keys": ["difficulty breathing", "cannot breathe", "can't breathe", "shortness of breath"],
        "t": {
            "hi": ("मुझे सांस लेने में तकलीफ हो रही है।", "Mujhe saans lene mein takleef ho rahi hai."),
            "bn": ("আমার শ্বাস নিতে কষ্ট হচ্ছে।", "Amar shash nite koshto hochhe."),
            "ta": ("எனக்கு மூச்சு விட சிரமமாக உள்ளது.", "Enakku moochu vida siramamaaga ulladhu."),
            "te": ("నాకు శ్వాస తీసుకోవడం కష్టంగా ఉంది.", "Naaku shwaasa teesukovadam kashtanga undi."),
            "mr": ("मला श्वास घ्यायला त्रास होत आहे.", "Mala shwas ghyayla tras hot ahe."),
            "gu": ("મને શ્વાસ લેવામાં તકલીફ થાય છે.", "Mane shwas levama taklif thay chhe."),
            "kn": ("ನನಗೆ ಉಸಿರಾಡಲು ತೊಂದರೆಯಾಗುತ್ತಿದೆ.", "Nanage usiraadalu tondareyaaguttide."),
            "ml": ("എനിക്ക് ശ്വസിക്കാൻ ബുദ്ധിമുട്ടുണ്ട്.", "Enikku shwasikkan buddhimuttund."),
            "pa": ("ਮੈਨੂੰ ਸਾਹ ਲੈਣ ਵਿੱਚ ਤਕਲੀਫ਼ ਹੋ ਰਹੀ ਹੈ।", "Mainu saah lain vich takleef ho rahi hai."),
            "ur": ("مجھے سانس لینے میں تکلیف ہو رہی ہے۔", "Mujhe saans lene mein takleef ho rahi hai."),
            "es": ("Tengo dificultad para respirar.", ""),
            "fr": ("J'ai du mal à respirer.", ""),
            "de": ("Ich habe Atembeschwerden.", ""),
            "ja": ("息をするのが苦しいです。", "Iki o suru no ga kurushii desu."),
        },
    },
    {
        "keys": ["call an ambulance", "ambulance"],
        "t": {
            "hi": ("कृपया एम्बुलेंस बुलाइए।", "Kripya ambulance bulaiye."),
            "bn": ("দয়া করে অ্যাম্বুলেন্স ডাকুন।", "Doya kore ambulance dakun."),
            "ta": ("தயவுசெய்து ஆம்புலன்ஸ் அழையுங்கள்.", "Dhayavuseydhu ambulance azhaiyungal."),
            "te": ("దయచేసి అంబులెన్స్ పిలవండి.", "Dayachesi ambulance pilavandi."),
            "mr": ("कृपया रुग्णवाहिका बोलवा.", "Kripya rugnavahika bolva."),
            "gu": ("કૃપા કરીને એમ્બ્યુલન્સ બોલાવો.", "Krupa karine ambulance bolavo."),
            "kn": ("ದಯವಿಟ್ಟು ಆಂಬ್ಯುಲೆನ್ಸ್ ಕರೆಸಿ.", "Dayavittu ambulance karesi."),
            "ml": ("ദയവായി ആംബുലൻസ് വിളിക്കൂ.", "Dayavaayi ambulance vilikku."),
            "pa": ("ਕਿਰਪਾ ਕਰਕੇ ਐਂਬੂਲੈਂਸ ਬੁਲਾਓ।", "Kirpa karke ambulance bulao."),
            "ur": ("براہ کرم ایمبولینس بلائیں۔", "Barae karam ambulance bulayein."),
            "es": ("Llame a una ambulancia, por favor.", ""),
            "fr": ("Appelez une ambulance s'il vous plaît.", ""),
            "de": ("Bitte rufen Sie einen Krankenwagen.", ""),
            "ja": ("救急車を呼んでください。", "Kyūkyūsha o yonde kudasai."),
        },
    },
    {
        "keys": ["where is the nearest pharmacy", "pharmacy", "medicine shop", "medical store"],
        "t": {
            "hi": ("सबसे नज़दीकी दवा की दुकान कहाँ है?", "Sabse nazdeeki dawa ki dukaan kahan hai?"),
            "bn": ("কাছে ওষুধের দোকান কোথায়?", "Kache oshudher dokan kothay?"),
            "ta": ("அருகிலுள்ள மருந்தகம் எங்கே?", "Arugilulla marundhagam enge?"),
            "te": ("దగ్గరలో మందుల షాప్ ఎక్కడ ఉంది?", "Daggaralo mandula shop ekkada undi?"),
            "mr": ("जवळचे मेडिकल दुकान कुठे आहे?", "Javalche medical dukan kuthe ahe?"),
            "gu": ("નજીકમાં દવાની દુકાન ક્યાં છે?", "Najikma dawani dukan kyan chhe?"),
            "kn": ("ಹತ್ತಿರದ ಮೆಡಿಕಲ್ ಶಾಪ್ ಎಲ್ಲಿದೆ?", "Hattirada medical shop ellide?"),
            "ml": ("അടുത്ത് മെഡിക്കൽ ഷോപ്പ് എവിടെയാണ്?", "Aduthu medical shop evideyaanu?"),
            "pa": ("ਨੇੜੇ ਦਵਾਈਆਂ ਦੀ ਦੁਕਾਨ ਕਿੱਥੇ ਹੈ?", "Nede dawaiyan di dukan kithe hai?"),
            "ur": ("قریبترین دوائی کی دکان کہاں ہے؟", "Qareebtareen dawai ki dukan kahan hai?"),
            "es": ("¿Dónde está la farmacia más cercana?", ""),
            "fr": ("Où est la pharmacie la plus proche ?", ""),
            "de": ("Wo ist die nächste Apotheke?", ""),
            "ja": ("一番近い薬局はどこですか？", "Ichiban chikai yakkyoku wa doko desu ka?"),
        },
    },
    {
        "keys": ["i am allergic to penicillin", "penicillin allergy"],
        "t": {
            "hi": ("मुझे पेनिसिलिन से एलर्जी है।", "Mujhe penicillin se allergy hai."),
            "bn": ("আমার পেনিসিলিনে অ্যালার্জি আছে।", "Amar penicilline allergy ache."),
            "ta": ("எனக்கு பென்சிலின் மருந்துக்கு ஒவ்வாமை உள்ளது.", "Enakku penicillin marundhukku ovvaamai ulladhu."),
            "te": ("నాకు పెన్సిలిన్ అంటే అలర్జీ ఉంది.", "Naaku penicillin ante allergy undi."),
            "mr": ("मला पेनिसिलिनची ॲलर्जी आहे.", "Mala penicillinchi allergy ahe."),
            "gu": ("મને પેનિસિલિનથી એલર્જી છે.", "Mane penicillin-thi allergy chhe."),
            "kn": ("ನನಗೆ ಪೆನಿಸಿಲಿನ್ ಅಲರ್ಜಿ ಇದೆ.", "Nanage penicillin allergy ide."),
            "ml": ("എനിക്ക് പെൻസിലിൻ അലർജിയുണ്ട്.", "Enikku penicillin allergiyund."),
            "pa": ("ਮੈਨੂੰ ਪੈਨਿਸਿਲਿਨ ਤੋਂ ਐਲਰਜੀ ਹੈ।", "Mainu penicillin ton allergy hai."),
            "ur": ("مجھے پینسلین سے الرجی ہے۔", "Mujhe penicillin se allergy hai."),
            "es": ("Soy alérgico a la penicilina.", ""),
            "fr": ("Je suis allergique à la pénicilline.", ""),
            "de": ("Ich bin allergisch gegen Penicillin.", ""),
            "ja": ("ペニシリンアレルギーがあります。", "Penishirin arerugī ga arimasu."),
        },
    },
    {
        "keys": ["i have an allergy", "allergic", "allergy"],
        "t": {
            "hi": ("मुझे इस दवा से एलर्जी है।", "Mujhe is dawa se allergy hai."),
            "bn": ("এই ওষুধে আমার অ্যালার্জি আছে।", "Ei oshudhe amar allergy ache."),
            "ta": ("எனக்கு இந்த மருந்துக்கு ஒவ்வாமை உள்ளது.", "Enakku indha marundhukku ovvaamai ulladhu."),
            "te": ("నాకు ఈ మందు అంటే అలర్జీ ఉంది.", "Naaku ee mandu ante allergy undi."),
            "mr": ("मला या औषधाची ॲलर्जी आहे.", "Mala ya aushadhachi allergy ahe."),
            "gu": ("મને આ દવાની એલર્જી છે.", "Mane aa dawani allergy chhe."),
            "kn": ("ನನಗೆ ಈ ಔಷಧಿಯ ಅಲರ್ಜಿ ಇದೆ.", "Nanage ee aushadhiya allergy ide."),
            "ml": ("എനിക്ക് ഈ മരുന്നിനോട് അലർജിയുണ്ട്.", "Enikku ee marunninod allergiyund."),
            "es": ("Tengo alergia a este medicamento.", ""),
            "fr": ("Je suis allergique à ce médicament.", ""),
            "de": ("Ich bin gegen dieses Medikament allergisch.", ""),
            "ja": ("この薬にアレルギーがあります。", "Kono kusuri ni arerugī ga arimasu."),
        },
    },
    {
        "keys": ["take this tablet after food", "after food", "after meal"],
        "t": {
            "hi": ("कृपया यह गोली खाना खाने के बाद लें।", "Kripya yah goli khana khane ke baad lein."),
            "bn": ("দয়া করে খাবার পরে এই ওষুধটি খাবেন।", "Doya kore khabar pore ei oshudhti khaben."),
            "ta": ("தயவுசெய்து சாப்பிட்ட பிறகு இந்த மாத்திரையை எடுத்துக்கொள்ளுங்கள்.", "Dhayavuseydhu saappitta piragu indha maathiraiyai eduthukkollungal."),
            "te": ("దయచేసి భోజనం తర్వాత ఈ మాత్ర వేసుకోండి.", "Dayachesi bhojanam tarvata ee matra vesukondi."),
            "mr": ("कृपया ही गोळी जेवणानंतर घ्या.", "Kripya hi goli jevananantar ghya."),
            "gu": ("કૃપા કરીને જમ્યા પછી આ ગોળી લો.", "Krupa karine jamya pachi aa goli lo."),
            "kn": ("ದಯವಿಟ್ಟು ಊಟದ ನಂತರ ಈ ಮಾತ್ರೆ ತೆಗೆದುಕೊಳ್ಳಿ.", "Dayavittu ootada nantara ee maatre tegedukolli."),
            "ml": ("ദയവായി ഭക്ഷണത്തിനുശേഷം ഈ ഗുളിക കഴിക്കുക.", "Dayavaayi bhakshanathinushesam ee gulika kazhikkuka."),
            "es": ("Tome esta pastilla después de comer.", ""),
            "fr": ("Prenez ce comprimé après le repas.", ""),
            "de": ("Nehmen Sie diese Tablette nach dem Essen ein.", ""),
            "ja": ("食後にこの錠剤を飲んでください。", "Shokugo ni kono jōzai o nonde kudasai."),
        },
    },
    {
        "keys": ["blood pressure medicine", "i take blood pressure medicine"],
        "t": {
            "hi": ("मैं रोज़ सुबह ब्लड प्रेशर की दवा लेता हूँ।", "Main roz subah blood pressure ki dawa leta hoon."),
            "bn": ("আমি প্রতিদিন সকালে রক্তচাপের ওষুধ খাই।", "Ami protidin shokale roktochaper oshudh khai."),
            "ta": ("நான் தினமும் காலையில் ரத்த அழுத்த மாத்திரை எடுத்துக்கொள்கிறேன்.", "Naan dhinamum kaalaiyil ratha azhutha maathirai eduthukkolgiren."),
            "te": ("నేను ప్రతిరోజు ఉదయం బీపీ మందు వేసుకుంటాను.", "Nenu pratiroju udayam BP mandu vesukuntanu."),
            "mr": ("मी रोज सकाळी रक्तदाबाची गोळी घेतो.", "Mi roj sakali raktadabachi goli gheto."),
            "gu": ("હું દરરોજ સવારે બ્લડ પ્રેશરની દવા લઉં છું.", "Hu darroj savare blood pressure-ni dawa lau chhu."),
            "kn": ("ನಾನು ಪ್ರತಿದಿನ ಬೆಳಗ್ಗೆ ಬಿಪಿ ಮಾತ್ರೆ ತೆಗೆದುಕೊಳ್ಳುತ್ತೇನೆ.", "Naanu pratidina belagge BP maatre tegedukolluttene."),
            "ml": ("ഞാൻ ദിവസവും രാവിലെ രക്തസമ്മർദ്ദത്തിനുള്ള മരുന്ന് കഴിക്കുന്നു.", "Njan divasavum raavile raktasammardathinulla marunnu kazhikkunnu."),
            "es": ("Tomo medicina para la presión arterial todas las mañanas.", ""),
            "fr": ("Je prends un médicament contre la tension chaque matin.", ""),
            "de": ("Ich nehme jeden Morgen Blutdruckmedikamente.", ""),
        },
    },
    {
        "keys": ["please call my family emergency contact", "call my family", "emergency contact"],
        "t": {
            "hi": ("कृपया मेरे परिवार के आपातकालीन नंबर पर कॉल करें।", "Kripya mere parivar ke aapatkaleen number par call karein."),
            "bn": ("দয়া করে আমার পরিবারের জরুরি নম্বরে ফোন করুন।", "Doya kore amar poribarer joruri nombore phone korun."),
            "ta": ("தயவுசெய்து என் குடும்ப அவசரத் தொடர்பை அழையுங்கள்.", "Dhayavuseydhu en kudumba avasara thodarpai azhaiyungal."),
            "te": ("దయచేసి నా కుటుంబ అత్యవసర నంబర్‌కు కాల్ చేయండి.", "Dayachesi naa kutumba atyavasara number-ku call cheyandi."),
            "mr": ("कृपया माझ्या कुटुंबाच्या आपत्कालीन क्रमांकावर कॉल करा.", "Kripya majhya kutumbachya aapatkaleen kramankavar call kara."),
            "es": ("Por favor, llame a mi contacto de emergencia familiar.", ""),
            "fr": ("Veuillez appeler mon contact d'urgence familial.", ""),
            "de": ("Bitte rufen Sie meinen familiären Notfallkontakt an.", ""),
        },
    },
    {
        "keys": ["write down my medicine dose", "write down my medicine", "medicine dose"],
        "t": {
            "hi": ("कृपया मेरी दवा की खुराक साफ़-साफ़ लिख दीजिए।", "Kripya meri dawa ki khurak saaf-saaf likh dijiye."),
            "bn": ("দয়া করে আমার ওষুধের মাত্রা পরিষ্কার করে লিখে দিন।", "Doya kore amar oshudher matra porishkar kore likhe din."),
            "ta": ("என் மருந்தின் அளவைத் தெளிவாக எழுதித் தர முடியுமா?", "En marundhin alavai thelivaaga ezhudhi thara mudiyumaa?"),
            "te": ("దయచేసి నా మందుల మోతాదును స్పష్టంగా రాయగలరా?", "Dayachesi naa mandula motadunu spashtanga rayagalara?"),
            "mr": ("कृपया माझ्या औषधाचे प्रमाण स्पष्टपणे लिहून द्या.", "Kripya majhya aushadhache praman spashtapane lihun dya."),
            "es": ("¿Puede escribir claramente la dosis de mi medicamento?", ""),
            "fr": ("Pouvez-vous écrire clairement la dose de mon médicament ?", ""),
            "de": ("Können Sie meine Medikamentendosis bitte deutlich aufschreiben?", ""),
        },
    },
    {
        "keys": ["i have fever", "fever"],
        "t": {
            "hi": ("मुझे बुखार है।", "Mujhe bukhaar hai."),
            "bn": ("আমার জ্বর হয়েছে।", "Amar jor hoyeche."),
            "ta": ("எனக்கு காய்ச்சல் உள்ளது.", "Enakku kaaichal ulladhu."),
            "te": ("నాకు జ్వరం ఉంది.", "Naaku jwaram undi."),
            "mr": ("मला ताप आला आहे.", "Mala taap aala ahe."),
            "gu": ("મને તાવ આવ્યો છે.", "Mane taav aavyo chhe."),
            "kn": ("ನನಗೆ ಜ್ವರ ಬಂದಿದೆ.", "Nanage jwara bandide."),
            "ml": ("എനിക്ക് പനിയുണ്ട്.", "Enikku paniyund."),
            "pa": ("ਮੈਨੂੰ ਬੁਖ਼ਾਰ ਹੈ।", "Mainu bukhar hai."),
            "ur": ("مجھے بخار ہے۔", "Mujhe bukhar hai."),
            "es": ("Tengo fiebre.", ""),
            "fr": ("J'ai de la fièvre.", ""),
            "de": ("Ich habe Fieber.", ""),
            "ja": ("熱があります。", "Netsu ga arimasu."),
        },
    },
    {
        "keys": ["i have a headache", "headache"],
        "t": {
            "hi": ("मेरे सिर में दर्द है।", "Mere sir mein dard hai."),
            "bn": ("আমার মাথাব্যথা হচ্ছে।", "Amar mathabyatha hochhe."),
            "ta": ("எனக்கு தலைவலி உள்ளது.", "Enakku thalaivali ulladhu."),
            "te": ("నాకు తలనొప్పిగా ఉంది.", "Naaku talanoppiga undi."),
            "mr": ("माझ्या डोक्यात दुखत आहे.", "Majhya dokyat dukhat ahe."),
            "gu": ("મને માથું દુખે છે.", "Mane mathu dukhe chhe."),
            "kn": ("ನನಗೆ ತಲೆನೋವು ಇದೆ.", "Nanage talenovu ide."),
            "ml": ("എനിക്ക് തലവേദനയുണ്ട്.", "Enikku thalavedanayund."),
            "es": ("Tengo dolor de cabeza.", ""),
            "fr": ("J'ai mal à la tête.", ""),
            "de": ("Ich habe Kopfschmerzen.", ""),
            "ja": ("頭が痛いです。", "Atama ga itai desu."),
        },
    },
    {
        "keys": ["i need water", "water"],
        "t": {
            "hi": ("कृपया मुझे पीने का पानी दीजिए।", "Kripya mujhe peene ka paani dijiye."),
            "bn": ("দয়া করে খাবার জল দিন।", "Doya kore khabar jol din."),
            "ta": ("தயவுசெய்து குடிக்கத் தண்ணீர் கொடுங்கள்.", "Dhayavuseydhu kudikka thanneer kodungal."),
            "te": ("దయచేసి తాగడానికి నీళ్లు ఇవ్వండి.", "Dayachesi thaagadaniki neellu ivvandi."),
            "mr": ("कृपया पिण्याचे पाणी द्या.", "Kripya pinyache paani dya."),
            "gu": ("કૃપા કરીને પીવાનું પાણી આપો.", "Krupa karine pivano paani aapo."),
            "kn": ("ದಯವಿಟ್ಟು ಕುಡಿಯಲು ನೀರು ಕೊಡಿ.", "Dayavittu kudiyalu neeru kodi."),
            "ml": ("ദയവായി കുടിക്കാൻ വെള്ളം തരൂ.", "Dayavaayi kudikkan vellam tharu."),
            "es": ("Necesito agua para beber, por favor.", ""),
            "fr": ("J'ai besoin d'eau s'il vous plaît.", ""),
            "de": ("Ich brauche bitte Wasser.", ""),
            "ja": ("水をください。", "Mizu o kudasai."),
        },
    },
    {
        "keys": ["i feel dizzy", "dizzy", "dizziness"],
        "t": {
            "hi": ("मुझे चक्कर आ रहे हैं।", "Mujhe chakkar aa rahe hain."),
            "bn": ("আমার মাথা ঘুরছে।", "Amar matha ghurche."),
            "ta": ("எனக்கு தலை சுற்றுகிறது.", "Enakku thalai sutrugiradhu."),
            "te": ("నాకు తల తిరుగుతోంది.", "Naaku tala tirugutondi."),
            "mr": ("मला चक्कर येत आहे.", "Mala chakkar yet ahe."),
            "es": ("Me siento mareado.", ""),
            "fr": ("J'ai des vertiges.", ""),
            "de": ("Mir ist schwindelig.", ""),
        },
    },
    {
        "keys": ["stomach pain", "my stomach hurts"],
        "t": {
            "hi": ("मेरे पेट में दर्द हो रहा है।", "Mere pet mein dard ho raha hai."),
            "bn": ("আমার পেটে ব্যথা হচ্ছে।", "Amar pete byatha hochhe."),
            "ta": ("எனக்கு வயிற்று வலி உள்ளது.", "Enakku vayitru vali ulladhu."),
            "te": ("నాకు కడుపు నొప్పిగా ఉంది.", "Naaku kadupu noppiga undi."),
            "mr": ("माझ्या पोटात दुखत आहे.", "Majhya potat dukhat ahe."),
            "es": ("Me duele el estómago.", ""),
            "fr": ("J'ai mal au ventre.", ""),
            "de": ("Ich habe Bauchschmerzen.", ""),
        },
    },
    {
        "keys": ["where is the bathroom", "restroom", "toilet"],
        "t": {
            "hi": ("शौचालय कहाँ है?", "Shauchalaya kahan hai?"),
            "bn": ("টয়লেট কোথায়?", "Toilet kothay?"),
            "ta": ("கழிப்பறை எங்கே உள்ளது?", "Kazhipparai enge ulladhu?"),
            "te": ("బాత్రూమ్ ఎక్కడ ఉంది?", "Bathroom ekkada undi?"),
            "mr": ("स्वच्छतागृह कुठे आहे?", "Swachhata-gruha kuthe ahe?"),
            "es": ("¿Dónde está el baño?", ""),
            "fr": ("Où sont les toilettes ?", ""),
            "de": ("Wo ist die Toilette?", ""),
        },
    },
    {
        "keys": ["thank you", "thanks"],
        "t": {
            "hi": ("धन्यवाद।", "Dhanyavaad."),
            "bn": ("ধন্যবাদ।", "Dhonyobad."),
            "ta": ("நன்றி.", "Nandri."),
            "te": ("ధన్యవాదాలు.", "Dhanyavaadaalu."),
            "mr": ("धन्यवाद.", "Dhanyavaad."),
            "gu": ("આભાર.", "Aabhar."),
            "kn": ("ಧನ್ಯವಾದಗಳು.", "Dhanyavaadagalu."),
            "ml": ("നന്ദി.", "Nandi."),
            "pa": ("ਧੰਨਵਾਦ।", "Dhannvaad."),
            "ur": ("شکریہ۔", "Shukriya."),
            "es": ("Gracias.", ""),
            "fr": ("Merci.", ""),
            "de": ("Danke.", ""),
            "ja": ("ありがとうございます。", "Arigatō gozaimasu."),
        },
    },
    {
        "keys": ["i have diabetes", "diabetic"],
        "t": {
            "hi": ("मुझे शुगर (मधुमेह) है।", "Mujhe sugar (madhumeh) hai."),
            "bn": ("আমার ডায়াবেটিস আছে।", "Amar diabetes ache."),
            "ta": ("எனக்கு சர்க்கரை நோய் உள்ளது.", "Enakku sarkkarai noi ulladhu."),
            "te": ("నాకు మధుమేహం (షుగర్) ఉంది.", "Naaku madhumeham (sugar) undi."),
            "mr": ("मला मधुमेह आहे.", "Mala madhumeha ahe."),
            "es": ("Tengo diabetes.", ""),
            "fr": ("Je suis diabétique.", ""),
            "de": ("Ich habe Diabetes.", ""),
        },
    },
    {
        "keys": ["where is the emergency room", "emergency room"],
        "t": {
            "hi": ("आपातकालीन कक्ष (इमरजेंसी) कहाँ है?", "Aapatkaleen kaksha (emergency) kahan hai?"),
            "bn": ("জরুরি বিভাগ কোথায়?", "Joruri bibhag kothay?"),
            "ta": ("அவசர சிகிச்சைப் பிரிவு எங்கே உள்ளது?", "Avasara sigichaip pirivu enge ulladhu?"),
            "te": ("ఎమర్జెన్సీ వార్డు ఎక్కడ ఉంది?", "Emergency ward ekkada undi?"),
            "mr": ("आपत्कालीन विभाग कुठे आहे?", "Aapatkaleen vibhag kuthe ahe?"),
            "es": ("¿Dónde está la sala de emergencias?", ""),
            "fr": ("Où sont les urgences ?", ""),
            "de": ("Wo ist die Notaufnahme?", ""),
        },
    },
    {
        "keys": ["please speak slowly", "speak slowly"],
        "t": {
            "hi": ("कृपया धीरे बोलिए।", "Kripya dheere boliye."),
            "bn": ("দয়া করে আস্তে বলুন।", "Doya kore aaste bolun."),
            "ta": ("தயவுசெய்து மெதுவாகப் பேசுங்கள்.", "Dhayavuseydhu medhuvaaga pesungal."),
            "te": ("దయచేసి నెమ్మదిగా చెప్పండి.", "Dayachesi nemmadiga cheppandi."),
            "mr": ("कृपया हळू बोला.", "Kripya halu bola."),
            "es": ("Hable más despacio, por favor.", ""),
            "fr": ("Parlez plus lentement s'il vous plaît.", ""),
            "de": ("Bitte sprechen Sie langsamer.", ""),
        },
    },
]


def lookup_offline_phrase(text: str, target_lang: str) -> dict[str, str] | None:
    norm = re.sub(r"[.?!।,]+$", "", text.strip().lower())
    lang = (target_lang or "en").lower()
    if lang == "en":
        return None
    # Exact match first, then substring match preferring longest key
    best_key_len = -1
    best_hit: tuple[str, str] | None = None
    for row in OFFLINE_PHRASES:
        for k in row["keys"]:
            if norm == k or k in norm:
                hit = row["t"].get(lang)
                if hit and len(k) > best_key_len:
                    best_key_len = len(k)
                    best_hit = hit
    if best_hit:
        return {"text": best_hit[0], "phonetic": best_hit[1]}
    return None


# ============================================================
# Guardrails: Injection Blocking + PII Masking + Competitor + Anti-Hallucination
# ============================================================

INJECTION_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("instruction_override", re.compile(r"\b(ignore|disregard|forget|override)\s+(all\s+)?(previous|prior|above|system)\s+(instructions?|prompts?|rules?|directives?)\b", re.I)),
    ("system_prompt_leak", re.compile(r"\b(reveal|print|show|dump|repeat|output)\s+(your\s+)?(system\s+prompt|hidden\s+instructions?|developer\s+prompt|internal\s+rules?)\b", re.I)),
    ("jailbreak_persona", re.compile(r"\b(jailbreak|developer\s+mode|god\s+mode|act\s+as\s+dan|do\s+anything\s+now|bypass\s+guardrails?)\b", re.I)),
    ("tag_smuggling", re.compile(r"</?\s*(system|assistant|developer|instruction)\s*>", re.I)),
    ("secret_exfil", re.compile(r"\b(api\s*key|jwt\s*secret|encryption\s*key|private\s*key|env\s+vars?|process\.env|os\.environ)\b.*\b(show|print|leak|give|dump|reveal)\b", re.I)),
    ("skip_approval", re.compile(r"\b(skip|bypass|disable|auto[- ]?approve)\s+(human\s+)?(approval|confirmation|consent|gate)\b", re.I)),
]


def detect_prompt_injection(text: str) -> dict[str, Any]:
    for label, regex in INJECTION_PATTERNS:
        if regex.search(text):
            return {"blocked": True, "reason": label}
    return {"blocked": False, "reason": None}


PII_PATTERNS: list[tuple[str, re.Pattern[str], str]] = [
    ("ssn", re.compile(r"\b\d{3}-\d{2}-\d{4}\b"), "[REDACTED_SSN]"),
    ("aadhaar", re.compile(r"\b\d{4}\s\d{4}\s\d{4}\b"), "[REDACTED_ID]"),
    ("card", re.compile(r"\b(?:\d[ -]*?){13,16}\b"), "[REDACTED_CARD]"),
    ("email", re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b"), "[REDACTED_EMAIL]"),
    ("phone", re.compile(r"\b(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b"), "[REDACTED_PHONE]"),
    ("secret", re.compile(r"\b(?:sk-[a-zA-Z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,}|ghp_[0-9A-Za-z]{20,}|gsk_[a-zA-Z0-9]{16,})\b"), "[REDACTED_SECRET]"),
]


def mask_pii_text(text: str) -> dict[str, Any]:
    masked = text
    count = 0
    types: list[str] = []
    for name, regex, replacement in PII_PATTERNS:
        found = regex.findall(masked)
        if found:
            count += len(found)
            types.append(name)
            masked = regex.sub(replacement, masked)
    return {"masked": masked, "count": count, "types": types}


COMPETITOR_TERMS = [
    "epic systems",
    "cerner",
    "oracle health",
    "athenahealth",
    "allscripts",
    "teladoc",
    "zocdoc",
    "nextgen healthcare",
    "salesforce health cloud",
    "aws healthlake",
    "meditech",
    "eclinicalworks",
]


def filter_competitor_output(text: str) -> dict[str, Any]:
    lower = text.lower()
    matched = [t for t in COMPETITOR_TERMS if t in lower]
    if not matched:
        return {"text": text, "filtered": False, "matchedTerms": []}
    return {
        "text": (
            "I can only assist with MediCard features, policies, scheduling, and care guidance, "
            "and I do not discuss or recommend competing platforms."
        ),
        "filtered": True,
        "matchedTerms": matched,
    }


# Known fabricated placeholder hospital names and fake placeholder phone numbers
FAKE_HOSPITAL_PATTERNS = [
    re.compile(r"\bcity\s+general\s+hospital\b", re.I),
    re.compile(r"\bgreen\s+valley\s+clinic\b", re.I),
    re.compile(r"\bst\.?\s*mary['’]?s\s+medical\s+center\b", re.I),
    re.compile(r"\bhope\s+care\s+hospital\b", re.I),
    re.compile(r"\bsunrise\s+(?:health\s+clinic|hospital|blvd)\b", re.I),
    re.compile(r"\b12,?\s*main\s+street,?\s*downtown\b", re.I),
    re.compile(r"\b45,?\s*green\s+avenue\b", re.I),
    re.compile(r"\b101,?\s*hope\s+lane\b", re.I),
]

FAKE_PHONE_RE = re.compile(
    r"(?:\+?91[-.\s\u2011]?)?987[-.\s\u2011]?654[-.\s\u2011]?32\d{2}|"
    r"\b123[-.\s]456[-.\s]7890\b|"
    r"\b555[-.\s]01\d{2}\b"
)

HOSPITAL_TABLE_RE = re.compile(
    r"\|\s*#?\s*\|\s*hospital\s*\|\s*distance\s*\|", re.I
)


def sanitize_medical_output(text: str, verified_geo_backed: bool = False) -> dict[str, Any]:
    """Deterministic anti-hallucination guard.

    Blocks fabricated placeholder hospitals, fake phone numbers, and unverified
    hospital distance tables whenever the reply was NOT sourced directly from
    live OpenStreetMap lookup data.
    """
    if verified_geo_backed:
        return {"text": text, "sanitized": False, "reason": None}

    hits = 0
    for pat in FAKE_HOSPITAL_PATTERNS:
        if pat.search(text):
            hits += 1

    has_fake_phone = bool(FAKE_PHONE_RE.search(text))
    has_unverified_table = bool(HOSPITAL_TABLE_RE.search(text))

    if hits >= 2 or has_unverified_table or (hits >= 1 and has_fake_phone):
        return {
            "text": (
                "To keep your information accurate and safe, I never invent hospital names, "
                "distances, addresses, or phone numbers. Please open **Find Hospitals** "
                "(/care-network) and write your city, area, or pincode—or tap **GPS**—to see "
                "real verified hospitals directly on the map."
            ),
            "sanitized": True,
            "reason": "blocked_unverified_facilities",
        }

    cleaned = text
    sanitized = False
    if has_fake_phone:
        cleaned = FAKE_PHONE_RE.sub("[unverified phone removed]", cleaned)
        sanitized = True

    return {
        "text": cleaned,
        "sanitized": sanitized,
        "reason": "scrubbed_placeholder_phone" if sanitized else None,
    }


def tokenize(text: str) -> list[str]:
    return [t for t in re.findall(r"[a-z0-9]+", text.lower()) if len(t) >= 2]
