export type TravelerLang = "en" | "es" | "fr" | "de" | "ja" | "hi";

export interface LanguageOption {
  code: TravelerLang;
  label: string;
  nativeLabel: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: "en", label: "English", nativeLabel: "English" },
  { code: "es", label: "Spanish", nativeLabel: "Español" },
  { code: "fr", label: "French", nativeLabel: "Français" },
  { code: "de", label: "German", nativeLabel: "Deutsch" },
  { code: "ja", label: "Japanese", nativeLabel: "日本語" },
  { code: "hi", label: "Hindi", nativeLabel: "हिन्दी" },
];

export const CURRENCY_OPTIONS = [
  { code: "USD", symbol: "$", name: "US Dollar" },
  { code: "EUR", symbol: "€", name: "Euro" },
  { code: "GBP", symbol: "£", name: "British Pound" },
  { code: "JPY", symbol: "¥", name: "Japanese Yen" },
  { code: "SGD", symbol: "S$", name: "Singapore Dollar" },
  { code: "THB", symbol: "฿", name: "Thai Baht" },
  { code: "INR", symbol: "₹", name: "Indian Rupee" },
  { code: "AUD", symbol: "A$", name: "Australian Dollar" },
  { code: "CAD", symbol: "C$", name: "Canadian Dollar" },
  { code: "KRW", symbol: "₩", name: "South Korean Won" },
  { code: "AED", symbol: "د.إ", name: "UAE Dirham" },
] as const;

export interface DestinationEmergencyInfo {
  code: string;
  country: string;
  ambulance: string;
  police: string;
  fire: string;
  medicalHelpline: string;
  timezone: string;
  currency: string;
  notes: string;
  localPhraseLang: TravelerLang;
}

export const DESTINATION_EMERGENCIES: DestinationEmergencyInfo[] = [
  {
    code: "US",
    country: "United States",
    ambulance: "911",
    police: "911",
    fire: "911",
    medicalHelpline: "988 (Crisis) · 211 (Community)",
    timezone: "America/New_York",
    currency: "USD",
    notes: "ER visits are legally stabilized regardless of insurance; request an itemized bill (superbill) for travel insurance.",
    localPhraseLang: "en",
  },
  {
    code: "JP",
    country: "Japan",
    ambulance: "119",
    police: "110",
    fire: "119",
    medicalHelpline: "#7119 (Tokyo triage) · 03-5285-8181 (English)",
    timezone: "Asia/Tokyo",
    currency: "JPY",
    notes: "Carry your passport at all times for clinic registration. Many clinics require upfront payment before insurance claims.",
    localPhraseLang: "ja",
  },
  {
    code: "GB",
    country: "United Kingdom",
    ambulance: "999",
    police: "999",
    fire: "999",
    medicalHelpline: "111 (NHS non-emergency)",
    timezone: "Europe/London",
    currency: "GBP",
    notes: "A&E emergency treatment is immediate; follow-up non-urgent care may carry visitor fees without reciprocal coverage.",
    localPhraseLang: "en",
  },
  {
    code: "FR",
    country: "France",
    ambulance: "15",
    police: "17",
    fire: "18",
    medicalHelpline: "112 (EU emergency)",
    timezone: "Europe/Paris",
    currency: "EUR",
    notes: "15 reaches SAMU medical dispatch directly. Pharmacies (green cross) handle minor symptoms and prescription renewals.",
    localPhraseLang: "fr",
  },
  {
    code: "DE",
    country: "Germany",
    ambulance: "112",
    police: "110",
    fire: "112",
    medicalHelpline: "116 117 (On-call doctor)",
    timezone: "Europe/Berlin",
    currency: "EUR",
    notes: "Keep your passport and insurance certificate ready. After-hours pharmacies are marked 'Notdienst'.",
    localPhraseLang: "de",
  },
  {
    code: "ES",
    country: "Spain",
    ambulance: "112",
    police: "091",
    fire: "080",
    medicalHelpline: "061 (Medical urgency)",
    timezone: "Europe/Madrid",
    currency: "EUR",
    notes: "112 dispatch supports English in major cities and tourist regions. Save hospital discharge summaries for insurer claims.",
    localPhraseLang: "es",
  },
  {
    code: "IT",
    country: "Italy",
    ambulance: "112",
    police: "112",
    fire: "115",
    medicalHelpline: "118 (Medical emergency)",
    timezone: "Europe/Rome",
    currency: "EUR",
    notes: "Look for 'Pronto Soccorso' signs for emergency rooms. EU and private travelers receive triage by urgency code.",
    localPhraseLang: "en",
  },
  {
    code: "TH",
    country: "Thailand",
    ambulance: "1669",
    police: "191",
    fire: "199",
    medicalHelpline: "1155 (Tourist Police, English)",
    timezone: "Asia/Bangkok",
    currency: "THB",
    notes: "International hospitals accept major travel insurers directly with a guarantee of payment letter.",
    localPhraseLang: "en",
  },
  {
    code: "SG",
    country: "Singapore",
    ambulance: "995",
    police: "999",
    fire: "995",
    medicalHelpline: "1777 (Non-emergency ambulance)",
    timezone: "Asia/Singapore",
    currency: "SGD",
    notes: "English is spoken across hospitals and pharmacies. Keep digital receipts with ICD codes for reimbursement.",
    localPhraseLang: "en",
  },
  {
    code: "IN",
    country: "India",
    ambulance: "108",
    police: "112",
    fire: "101",
    medicalHelpline: "102 (Ambulance) · 112 (All-in-one)",
    timezone: "Asia/Kolkata",
    currency: "INR",
    notes: "112 works nationwide across mobile networks. Multi-specialty hospitals in major cities issue itemized bills in English.",
    localPhraseLang: "hi",
  },
  {
    code: "AU",
    country: "Australia",
    ambulance: "000",
    police: "000",
    fire: "000",
    medicalHelpline: "1800 022 222 (Healthdirect 24/7)",
    timezone: "Australia/Sydney",
    currency: "AUD",
    notes: "Mobile phones can also dial 112 in low-coverage areas. Keep pharmacy receipts for prescriptions.",
    localPhraseLang: "en",
  },
  {
    code: "CA",
    country: "Canada",
    ambulance: "911",
    police: "911",
    fire: "911",
    medicalHelpline: "811 (Provincial nurse line)",
    timezone: "America/Toronto",
    currency: "CAD",
    notes: "Visitors require travel medical insurance for hospital and walk-in clinic charges; ask for receipts in English or French.",
    localPhraseLang: "en",
  },
  {
    code: "KR",
    country: "South Korea",
    ambulance: "119",
    police: "112",
    fire: "119",
    medicalHelpline: "1339 (Emergency medical interpretation)",
    timezone: "Asia/Seoul",
    currency: "KRW",
    notes: "1330 Korea Travel Hotline also assists with hospital directions in multiple languages.",
    localPhraseLang: "en",
  },
  {
    code: "AE",
    country: "United Arab Emirates",
    ambulance: "998",
    police: "999",
    fire: "997",
    medicalHelpline: "800 342 (Dubai Health Authority)",
    timezone: "Asia/Dubai",
    currency: "AED",
    notes: "Controlled medications from abroad require prior approval check; carry original prescriptions in English.",
    localPhraseLang: "en",
  },
  {
    code: "MX",
    country: "Mexico",
    ambulance: "911",
    police: "911",
    fire: "911",
    medicalHelpline: "078 (Tourist assistance)",
    timezone: "America/Mexico_City",
    currency: "MXN",
    notes: "Private hospitals may require a deposit or card authorization before discharge; keep all official invoices (facturas).",
    localPhraseLang: "es",
  },
];

export interface MedicalPhraseItem {
  id: string;
  category: "Urgent" | "Allergies & Meds" | "Insurance & Admin";
  en: string;
  translations: Record<TravelerLang, { text: string; phonetic?: string }>;
}

export const MEDICAL_PHRASEBOOK: MedicalPhraseItem[] = [
  {
    id: "need-doctor",
    category: "Urgent",
    en: "I am a foreign traveler and I need urgent medical help.",
    translations: {
      en: { text: "I am a foreign traveler and I need urgent medical help." },
      es: { text: "Soy un viajero extranjero y necesito ayuda médica urgente.", phonetic: "Soy oon byah-HEH-roh eks-trahn-HEH-roh ee neh-seh-SEE-toh ah-YOO-dah MEH-dee-kah oor-HEN-teh." },
      fr: { text: "Je suis un voyageur étranger et j’ai besoin d’une aide médicale urgente.", phonetic: "Zhuh swee uhn vwah-yah-ZHUHR ay-trahn-ZHAY ay zhay buh-ZWAHN doon ed may-dee-KAL oor-ZHAHNT." },
      de: { text: "Ich bin ausländischer Reisender und brauche dringend ärztliche Hilfe.", phonetic: "Ikh bin OW-slen-dish-er RY-zen-der oont BROW-kheh DRING-ent ERTST-likh-eh HIL-feh." },
      ja: { text: "外国人旅行者です。緊急の医療支援が必要です。", phonetic: "Gai-ko-ku-jin ryo-kō-sha desu. Kin-kyū no i-ryō shi-en ga hi-tsu-yō desu." },
      hi: { text: "मैं एक विदेशी यात्री हूँ और मुझे तुरंत चिकित्सा सहायता चाहिए।", phonetic: "Main ek videshi yatri hoon aur mujhe turant chikitsa sahayata chahiye." },
    },
  },
  {
    id: "chest-pain",
    category: "Urgent",
    en: "I have chest pain and difficulty breathing.",
    translations: {
      en: { text: "I have chest pain and difficulty breathing." },
      es: { text: "Tengo dolor en el pecho y dificultad para respirar.", phonetic: "TEN-goh doh-LOHR en el PEH-choh ee dee-fee-kool-TAHD PAH-rah rehs-pee-RAHR." },
      fr: { text: "J’ai une douleur à la poitrine et du mal à respirer.", phonetic: "Zhay oon doo-LUHR ah lah pwah-TREEN ay doo mal ah rehs-pee-RAY." },
      de: { text: "Ich habe Brustschmerzen und Atemnot.", phonetic: "Ikh HAH-beh BROOST-shmert-sen oont AH-tem-noht." },
      ja: { text: "胸が痛み、息が苦しいです。", phonetic: "Mu-ne ga i-ta-mi, i-ki ga ku-ru-shii desu." },
      hi: { text: "मुझे सीने में दर्द और सांस लेने में कठिनाई हो रही है।", phonetic: "Mujhe seene mein dard aur saans lene mein kathinai ho rahi hai." },
    },
  },
  {
    id: "allergy",
    category: "Allergies & Meds",
    en: "I have a severe medication / food allergy. Please check before giving medicine.",
    translations: {
      en: { text: "I have a severe medication / food allergy. Please check before giving medicine." },
      es: { text: "Tengo una alergia grave a medicamentos o alimentos. Por favor verifique antes de darme medicina." },
      fr: { text: "J’ai une allergie grave aux médicaments ou aux aliments. Veuillez vérifier avant de donner un traitement." },
      de: { text: "Ich habe eine schwere Medikamenten- oder Lebensmittelallergie. Bitte prüfen Sie dies vor der Behandlung." },
      ja: { text: "薬または食物の重いアレルギーがあります。投薬前に確認してください。", phonetic: "Ku-su-ri ma-ta wa sho-ku-mo-tsu no o-moi a-re-ru-gī ga a-ri-ma-su." },
      hi: { text: "मुझे दवा या भोजन से गंभीर एलर्जी है। कृपया दवा देने से पहले जाँच लें।", phonetic: "Mujhe dawa ya bhojan se gambhir allergy hai. Kripya dawa dene se pehle jaanch lein." },
    },
  },
  {
    id: "current-meds",
    category: "Allergies & Meds",
    en: "I take daily prescription medication shown on my emergency card.",
    translations: {
      en: { text: "I take daily prescription medication shown on my emergency card." },
      es: { text: "Tomo medicamentos recetados a diario que figuran en mi tarjeta de emergencia." },
      fr: { text: "Je prends un traitement quotidien indiqué sur ma carte d’urgence." },
      de: { text: "Ich nehme täglich verschriebene Medikamente ein, die auf meiner Notfallkarte stehen." },
      ja: { text: "緊急カードに記載されている処方薬を毎日服用しています。", phonetic: "Kin-kyū kā-do ni ki-sai sa-re-te i-ru sho-hō-ya-ku o mai-ni-chi fu-ku-yō shi-te i-ma-su." },
      hi: { text: "मैं रोज़ाना जो दवाइयाँ लेता हूँ वे मेरे आपातकालीन कार्ड पर लिखी हैं।" },
    },
  },
  {
    id: "insurance-receipt",
    category: "Insurance & Admin",
    en: "I have travel medical insurance. Please provide an itemized receipt and medical summary in English.",
    translations: {
      en: { text: "I have travel medical insurance. Please provide an itemized receipt and medical summary in English." },
      es: { text: "Tengo seguro médico de viaje. Por favor, deme un recibo detallado y un informe médico en inglés." },
      fr: { text: "J’ai une assurance médicale de voyage. Veuillez fournir une facture détaillée et un compte rendu en anglais." },
      de: { text: "Ich habe eine Reisekrankenversicherung. Bitte stellen Sie eine detaillierte Rechnung und einen Arztbericht auf Englisch aus." },
      ja: { text: "海外旅行保険に加入しています。英語の領収書と診断書をお願いします。", phonetic: "Kai-gai ryo-kō ho-ken ni ka-nyū shi-te i-ma-su. Ei-go no ryō-shū-sho to shin-dan-sho o o-ne-gai shi-ma-su." },
      hi: { text: "मेरे पास ट्रैवल मेडिकल इंश्योरेंस है। कृपया अंग्रेजी में विस्तृत बिल और मेडिकल रिपोर्ट दें।" },
    },
  },
  {
    id: "call-embassy",
    category: "Insurance & Admin",
    en: "Please help me contact my emergency contact or my country's embassy.",
    translations: {
      en: { text: "Please help me contact my emergency contact or my country's embassy." },
      es: { text: "Por favor ayúdeme a contactar a mi contacto de emergencia o a la embajada de mi país." },
      fr: { text: "Veuillez m’aider à contacter mon proche d’urgence ou l’ambassade de mon pays." },
      de: { text: "Bitte helfen Sie mir, meinen Notfallkontakt oder die Botschaft meines Landes zu erreichen." },
      ja: { text: "緊急連絡先または自国の大使館への連絡を手伝ってください。", phonetic: "Kin-kyū ren-ra-ku-sa-ki ma-ta wa ji-ko-ku no tai-shi-kan e no ren-ra-ku o te-tsu-dat-te ku-da-sai." },
      hi: { text: "कृपया मेरे आपातकालीन संपर्क या मेरे देश के दूतावास से संपर्क करने में मेरी मदद करें।" },
    },
  },
];

export interface TravelerMedicalCard {
  fullName: string;
  homeCountry: string;
  passportLast4: string;
  bloodType: string;
  allergies: string;
  medications: string;
  conditions: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  insurerName: string;
  policyNumber: string;
  insurerPhone: string;
}

export const EMPTY_TRAVELER_CARD: TravelerMedicalCard = {
  fullName: "",
  homeCountry: "",
  passportLast4: "",
  bloodType: "",
  allergies: "",
  medications: "",
  conditions: "",
  emergencyContactName: "",
  emergencyContactPhone: "",
  insurerName: "",
  policyNumber: "",
  insurerPhone: "",
};

export const UI_LABELS: Record<
  TravelerLang,
  {
    overview: string;
    travelAid: string;
    scheduling: string;
    careNetwork: string;
    clinical: string;
    dataSearch: string;
    workspace: string;
    aiAssistant: string;
    signOut: string;
  }
> = {
  en: {
    overview: "Overview",
    travelAid: "Traveler aid",
    scheduling: "Scheduling",
    careNetwork: "Care network",
    clinical: "Clinical & identity",
    dataSearch: "Data & search",
    workspace: "Workspace",
    aiAssistant: "AI assistant",
    signOut: "Sign out",
  },
  es: {
    overview: "Resumen",
    travelAid: "Ayuda al viajero",
    scheduling: "Agenda",
    careNetwork: "Red médica",
    clinical: "Clínica e identidad",
    dataSearch: "Datos y búsqueda",
    workspace: "Espacio",
    aiAssistant: "Asistente IA",
    signOut: "Cerrar sesión",
  },
  fr: {
    overview: "Aperçu",
    travelAid: "Aide voyageur",
    scheduling: "Rendez-vous",
    careNetwork: "Réseau médical",
    clinical: "Clinique & identité",
    dataSearch: "Données & recherche",
    workspace: "Espace",
    aiAssistant: "Assistant IA",
    signOut: "Déconnexion",
  },
  de: {
    overview: "Übersicht",
    travelAid: "Reisehilfe",
    scheduling: "Termine",
    careNetwork: "Kliniken",
    clinical: "Klinik & Ausweis",
    dataSearch: "Daten & Suche",
    workspace: "Workspace",
    aiAssistant: "KI-Assistent",
    signOut: "Abmelden",
  },
  ja: {
    overview: "概要",
    travelAid: "渡航サポート",
    scheduling: "予約・予定",
    careNetwork: "医療マップ",
    clinical: "記録・認証",
    dataSearch: "データ検索",
    workspace: "ワークスペース",
    aiAssistant: "AIアシスタント",
    signOut: "サインアウト",
  },
  hi: {
    overview: "सारांश",
    travelAid: "यात्री सहायता",
    scheduling: "शेड्यूलिंग",
    careNetwork: "अस्पताल नेटवर्क",
    clinical: "क्लिनिकल व पहचान",
    dataSearch: "डेटा व खोज",
    workspace: "वर्कस्पेस",
    aiAssistant: "AI सहायक",
    signOut: "साइन आउट",
  },
};
