import { ALL_LANGUAGES, type AppLanguage } from "./i18n/languages";
import { TRANSLATIONS } from "./i18n/translations";

export type TravelerLang = AppLanguage;

export interface LanguageOption {
  code: TravelerLang;
  label: string;
  nativeLabel: string;
  group?: "default" | "indian" | "international";
  region?: string;
  rtl?: boolean;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = ALL_LANGUAGES.map((l) => ({
  code: l.code,
  label: l.label,
  nativeLabel: l.nativeLabel,
  group: l.group,
  region: l.region,
  rtl: l.rtl,
}));

export const CURRENCY_OPTIONS = [
  { code: "INR", symbol: "₹", name: "Indian Rupee" },
  { code: "USD", symbol: "$", name: "US Dollar" },
  { code: "EUR", symbol: "€", name: "Euro" },
  { code: "GBP", symbol: "£", name: "British Pound" },
  { code: "JPY", symbol: "¥", name: "Japanese Yen" },
  { code: "SGD", symbol: "S$", name: "Singapore Dollar" },
  { code: "THB", symbol: "฿", name: "Thai Baht" },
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
  translations: Partial<Record<TravelerLang, { text: string; phonetic?: string }>> & {
    en: { text: string; phonetic?: string };
  };
}

export const MEDICAL_PHRASEBOOK: MedicalPhraseItem[] = [
  {
    id: "need-doctor",
    category: "Urgent",
    en: "I am a traveler and I need urgent medical help.",
    translations: {
      en: { text: "I am a traveler and I need urgent medical help." },
      hi: { text: "मैं एक यात्री हूँ और मुझे तुरंत चिकित्सा सहायता चाहिए।", phonetic: "Main ek yatri hoon aur mujhe turant chikitsa sahayata chahiye." },
      bn: { text: "আমি একজন ভ্রমণকারী এবং আমার জরুরি চিকিৎসা সহায়তা প্রয়োজন।" },
      te: { text: "నేను ప్రయాణికుడిని, నాకు తక్షణ వైద్య సహాయం కావాలి." },
      mr: { text: "मी एक प्रवासी आहे आणि मला तातडीची वैद्यकीय मदत हवी आहे." },
      ta: { text: "நான் ஒரு பயணி, எனக்கு அவசர மருத்துவ உதவி தேவை." },
      ur: { text: "میں ایک مسافر ہوں اور مجھے فوری طبی مدد چاہیے۔" },
      gu: { text: "હું એક પ્રવાસી છું અને મને તાત્કાલિક તબીબી મદદ જોઈએ છે." },
      kn: { text: "ನಾನು ಒಬ್ಬ ಪ್ರಯಾಣಿಕ, ನನಗೆ ತುರ್ತು ವೈದ್ಯಕೀಯ ಸಹಾಯ ಬೇಕು." },
      ml: { text: "ഞാൻ ഒരു യാത്രക്കാരനാണ്, എനിക്ക് അടിയന്തര വൈദ്യസഹായം ആവശ്യമാണ്." },
      or: { text: "ମୁଁ ଜଣେ ଯାତ୍ରୀ ଏବଂ ମୋତେ ତୁରନ୍ତ ଚିକିତ୍ସା ସହାୟତା ଦରକାର।" },
      pa: { text: "ਮੈਂ ਇੱਕ ਯਾਤਰੀ ਹਾਂ ਅਤੇ ਮੈਨੂੰ ਤੁਰੰਤ ਡਾਕਟਰੀ ਮਦਦ ਚਾਹੀਦੀ ਹੈ।" },
      as: { text: "মই এজন যাত্ৰী আৰু মোক জৰুৰী চিকিৎসা সহায়ৰ প্ৰয়োজন।" },
      mai: { text: "हम एक यात्री छी आ हमरा तुरंत चिकित्सा सहायता चाही।" },
      sat: { text: "ᱤᱧ ᱫᱚ ᱢᱤᱫ ᱫᱟᱬᱟᱱᱤᱡ ᱠᱟᱹᱱᱟᱹᱧ ᱟᱨ ᱤᱧ ᱞᱚᱜᱚᱱ ᱨᱟᱱ-ᱢᱩᱨᱜᱟᱹᱱ ᱜᱚᱲᱚ ᱞᱟᱹᱠᱛᱤ ᱠᱟᱱᱟ।" },
      ks: { text: "بٕہ چھُس اَکھ مُسافِر تہٕ مےٚ چھُ فوري طِبی مَدَد ضَرورَت۔" },
      ne: { text: "म एक यात्री हुँ र मलाई तुरुन्त चिकित्सा सहायता चाहिन्छ।" },
      kok: { text: "हांव एक प्रवासी आसां आनी म्हाका ताकतिकेची वैजकी मजत जाय." },
      sd: { text: "مان هڪ مسافر آهيان ۽ مونکي فوري طبي مدد جي ضرورت آهي." },
      doi: { text: "में इक यात्री आं ते मिगी फौरन डाक्टरी मदाद चाहीदी ऐ।" },
      mni: { text: "ꯑꯩꯍꯥꯛ ꯆꯠꯊꯣꯛ-ꯆꯠꯁꯤꯟ ꯇꯧꯕ ꯃꯤꯑꯣꯏ ꯑꯃꯅꯤ ꯑꯃꯁꯨꯡ ꯑꯩꯉꯣꯟꯗ ꯈꯨꯗꯛꯀꯤ ꯑꯣꯏꯕ ꯃꯦꯗꯤꯀꯦꯜ ꯃꯇꯦꯡ ꯃꯊꯧ ꯇꯥꯏ꯫" },
      brx: { text: "आं सासे दावबायग्रा आरो आंनो गोख्रै देहाफाहाम हेफाजाब नांगौ।" },
      sa: { text: "अहम् एकः यात्री अस्मि, मह्यं त्वरितं चिकित्सासहाय्यम् आवश्यकम्।" },
      es: { text: "Soy un viajero y necesito ayuda médica urgente." },
      fr: { text: "Je suis un voyageur et j’ai besoin d’une aide médicale urgente." },
      de: { text: "Ich bin Reisender und brauche dringend ärztliche Hilfe." },
      ja: { text: "旅行者です。緊急の医療支援が必要です。" },
    },
  },
  {
    id: "chest-pain",
    category: "Urgent",
    en: "I have chest pain and difficulty breathing.",
    translations: {
      en: { text: "I have chest pain and difficulty breathing." },
      hi: { text: "मुझे सीने में दर्द और सांस लेने में कठिनाई हो रही है।", phonetic: "Mujhe seene mein dard aur saans lene mein kathinai ho rahi hai." },
      bn: { text: "আমার বুকে ব্যথা এবং শ্বাস নিতে কষ্ট হচ্ছে।" },
      te: { text: "నాకు ఛాతీలో నొప్పి మరియు శ్వాస తీసుకోవడం కష్టంగా ఉంది." },
      mr: { text: "माझ्या छातीत दुखत आहे आणि श्वास घेण्यास त्रास होत आहे." },
      ta: { text: "எனக்கு நெஞ்சு வலி மற்றும் மூச்சு விடுவதில் சிரமம் உள்ளது." },
      ur: { text: "میرے سینے میں درد ہے اور سانس لینے میں دشواری ہو رہی ہے۔" },
      gu: { text: "મને છાતીમાં દુખાવો છે અને શ્વાસ લેવામાં તકલીફ થાય છે." },
      kn: { text: "ನನಗೆ ಎದೆ ನೋವು ಮತ್ತು ಉಸಿರಾಡಲು ತೊಂದರೆಯಾಗುತ್ತಿದೆ." },
      ml: { text: "എനിക്ക് നെഞ്ചുവേദനയും ശ്വാസംമുട്ടലും ഉണ്ട്." },
      or: { text: "ମୋ ଛାତିରେ ଯନ୍ତ୍ରଣା ହେଉଛି ଏବଂ ନିଶ୍ୱାସ ନେବାରେ କଷ୍ଟ ହେଉଛି।" },
      pa: { text: "ਮੇਰੀ ਛਾਤੀ ਵਿੱਚ ਦਰਦ ਹੈ ਅਤੇ ਸਾਹ ਲੈਣ ਵਿੱਚ ਤਕਲੀਫ਼ ਹੋ ਰਹੀ ਹੈ।" },
      as: { text: "মোৰ বুকুত বিষ হৈছে আৰু উশাহ লোৱাত কষ্ট হৈছে।" },
      mai: { text: "हमरा छाती मे दर्द अछि आ साँस लेब मे दिक्कत भऽ रहल अछि।" },
      ks: { text: "مےٚ چھُ سؠنَس مَنٛز دَرد تہٕ سانس ہؠنَس مَنٛز تکلیف۔" },
      ne: { text: "मलाई छाती दुखेको छ र सास फेर्न गाह्रो भइरहेको छ।" },
      kok: { text: "म्हाका हरड्यांत दुखता आनी स्वास घेवपाक त्रास जाता." },
      sd: { text: "مونکي سيني ۾ سور آهي ۽ ساهه کڻڻ ۾ تڪليف آهي." },
      doi: { text: "मिगी छाती च दर्द ऐ ते साऽ लैने च तंगी होआ करदी ऐ।" },
      sa: { text: "मम वक्षसि वेदना अस्ति, श्वासग्रहणे च कष्टम्।" },
      es: { text: "Tengo dolor en el pecho y dificultad para respirar." },
      fr: { text: "J’ai une douleur à la poitrine et du mal à respirer." },
      de: { text: "Ich habe Brustschmerzen und Atemnot." },
      ja: { text: "胸が痛み、息が苦しいです。" },
    },
  },
  {
    id: "allergy",
    category: "Allergies & Meds",
    en: "I have a severe medication or food allergy. Please check before giving medicine.",
    translations: {
      en: { text: "I have a severe medication or food allergy. Please check before giving medicine." },
      hi: { text: "मुझे दवा या भोजन से गंभीर एलर्जी है। कृपया दवा देने से पहले जाँच लें।" },
      bn: { text: "আমার ওষুধ বা খাবারে তীব্র অ্যালার্জি আছে। ওষুধ দেওয়ার আগে অনুগ্রহ করে যাচাই করুন।" },
      te: { text: "నాకు మందులు లేదా ఆహారంతో తీవ్రమైన అలర్జీ ఉంది. మందు ఇచ్చే ముందు తనిఖీ చేయండి." },
      mr: { text: "मला औषध किंवा अन्नाची गंभीर अ‍ॅलर्जी आहे. कृपया औषध देण्यापूर्वी तपासा." },
      ta: { text: "எனக்கு மருந்து அல்லது உணவு ஒவ்வாமை உள்ளது. மருந்து கொடுக்கும் முன் சரிபார்க்கவும்." },
      ur: { text: "مجھے دوا یا خوراک سے شدید الرجی ہے۔ براہ کرم دوا دینے سے پہلے جانچ لیں۔" },
      gu: { text: "મને દવા અથવા ખોરાકની ગંભીર એલર્જી છે. કૃપા કરીને દવા આપતા પહેલા તપાસો." },
      kn: { text: "ನನಗೆ ಔಷಧಿ ಅಥವಾ ಆಹಾರದಿಂದ ತೀವ್ರ ಅಲರ್ಜಿ ಇದೆ. ದಯವಿಟ್ಟು ಔಷಧಿ ನೀಡುವ ಮೊದಲು ಪರಿಶೀಲಿಸಿ." },
      ml: { text: "എനിക്ക് മരുന്നിനോ ഭക്ഷണത്തിനോ കടുത്ത അലർജിയുണ്ട്. മരുന്ന് നൽകുന്നതിന് മുമ്പ് പരിശോധിക്കുക." },
      or: { text: "ମୋର ଔଷଧ କିମ୍ବା ଖାଦ୍ୟରେ ଗୁରୁତର ଆଲର୍ଜି ଅଛି। ଦୟାକରି ଔଷଧ ଦେବା ପୂର୍ବରୁ ଯାଞ୍ଚ କରନ୍ତୁ।" },
      pa: { text: "ਮੈਨੂੰ ਦਵਾਈ ਜਾਂ ਭੋਜਨ ਤੋਂ ਗੰਭੀਰ ਐਲਰਜੀ ਹੈ। ਕਿਰਪਾ ਕਰਕੇ ਦਵਾਈ ਦੇਣ ਤੋਂ ਪਹਿਲਾਂ ਜਾਂਚ ਕਰੋ।" },
      as: { text: "মোৰ দৰব বা খাদ্যৰ তীব্ৰ এলাৰ্জি আছে। অনুগ্ৰহ কৰি দৰব দিয়াৰ আগতে পৰীক্ষা কৰক।" },
      ne: { text: "मलाई औषधि वा खानाको गम्भीर एलर्जी छ। कृपया औषधि दिनुअघि जाँच गर्नुहोस्।" },
      es: { text: "Tengo una alergia grave a medicamentos o alimentos. Por favor verifique antes de darme medicina." },
      fr: { text: "J’ai une allergie grave aux médicaments ou aux aliments. Veuillez vérifier avant tout traitement." },
      de: { text: "Ich habe eine schwere Medikamenten- oder Lebensmittelallergie. Bitte vor der Gabe prüfen." },
      ja: { text: "薬または食物の重いアレルギーがあります。投薬前に確認してください。" },
    },
  },
  {
    id: "current-meds",
    category: "Allergies & Meds",
    en: "I take daily prescription medication shown on my emergency card.",
    translations: {
      en: { text: "I take daily prescription medication shown on my emergency card." },
      hi: { text: "मैं रोज़ाना जो दवाइयाँ लेता हूँ वे मेरे आपातकालीन कार्ड पर लिखी हैं।" },
      bn: { text: "আমি প্রতিদিন যে ওষুধগুলো খাই তা আমার জরুরি কার্ডে লেখা আছে।" },
      te: { text: "నేను ప్రతిరోజూ తీసుకునే మందులు నా అత్యవసర కార్డులో ఉన్నాయి." },
      mr: { text: "मी दररोज घेत असलेली औषधे माझ्या आपत्कालीन कार्डवर लिहिली आहेत." },
      ta: { text: "நான் தினமும் எடுக்கும் மருந்துகள் எனது அவசர அட்டையில் உள்ளன." },
      ur: { text: "میں روزانہ جو دوائیں لیتا ہوں وہ میرے ایمرجنسی کارڈ پر درج ہیں۔" },
      gu: { text: "હું દરરોજ જે દવાઓ લઉં છું તે મારા ઇમરજન્સી કાર્ડ પર દર્શાવેલ છે." },
      kn: { text: "ನಾನು ಪ್ರತಿದಿನ ತೆಗೆದುಕೊಳ್ಳುವ ಔಷಧಿಗಳು ನನ್ನ ತುರ್ತು ಕಾರ್ಡ್‌ನಲ್ಲಿವೆ." },
      ml: { text: "ഞാൻ ദിവസവും കഴിക്കുന്ന മരുന്നുകൾ എന്റെ എമർജൻസി കാർഡിൽ കാണിച്ചിട്ടുണ്ട്." },
      pa: { text: "ਮੈਂ ਰੋਜ਼ਾਨਾ ਜੋ ਦਵਾਈਆਂ ਲੈਂਦਾ ਹਾਂ ਉਹ ਮੇਰੇ ਐਮਰਜੈਂਸੀ ਕਾਰਡ ਉੱਤੇ ਲਿਖੀਆਂ ਹਨ।" },
      es: { text: "Tomo medicamentos recetados a diario que figuran en mi tarjeta de emergencia." },
      fr: { text: "Je prends un traitement quotidien indiqué sur ma carte d’urgence." },
      de: { text: "Ich nehme täglich verschriebene Medikamente ein, die auf meiner Notfallkarte stehen." },
      ja: { text: "緊急カードに記載されている処方薬を毎日服用しています。" },
    },
  },
  {
    id: "insurance-receipt",
    category: "Insurance & Admin",
    en: "I have medical insurance. Please provide an itemized bill and discharge summary.",
    translations: {
      en: { text: "I have medical insurance. Please provide an itemized bill and discharge summary." },
      hi: { text: "मेरे पास मेडिकल बीमा है। कृपया विस्तृत बिल और डिस्चार्ज सारांश दें।" },
      bn: { text: "আমার স্বাস্থ্য বীমা আছে। অনুগ্রহ করে বিস্তারিত বিল এবং ডিসচার্জ সামারি দিন।" },
      te: { text: "నాకు ఆరోగ్య బీమా ఉంది. దయచేసి వివరణాత్మక బిల్లు మరియు డిశ్చార్జ్ సారాంశం ఇవ్వండి." },
      mr: { text: "माझ्याकडे वैद्यकीय विमा आहे. कृपया सविस्तर बिल आणि डिस्चार्ज रिपोर्ट द्या." },
      ta: { text: "என்னிடம் மருத்துவ காப்பீடு உள்ளது. விரிவான ரசீது மற்றும் மருத்துவ அறிக்கை வழங்கவும்." },
      ur: { text: "میرے پاس طبی انشورنس ہے۔ براہ کرم تفصیلی بل اور ڈسچارج سمری فراہم کریں۔" },
      gu: { text: "મારી પાસે મેડિકલ વીમો છે. કૃપા કરીને વિગતવાર બિલ અને ડિસ્ચાર્જ સારાંશ આપો." },
      kn: { text: "ನನಗೆ ವೈದ್ಯಕೀಯ ವಿಮೆ ಇದೆ. ದಯವಿಟ್ಟು ವಿವರವಾದ ಬಿಲ್ ಮತ್ತು ಡಿಸ್ಚಾರ್ಜ್ ವರದಿ ನೀಡಿ." },
      ml: { text: "എനിക്ക് മെഡിക്കൽ ഇൻഷുറൻസ് ഉണ്ട്. വിശദമായ ബില്ലും ഡിസ്ചാർജ് സമ്മറിയും നൽകുക." },
      pa: { text: "ਮੇਰੇ ਕੋਲ ਮੈਡੀਕਲ ਬੀਮਾ ਹੈ। ਕਿਰਪਾ ਕਰਕੇ ਵਿਸਥਾਰਿਤ ਬਿੱਲ ਅਤੇ ਡਿਸਚਾਰਜ ਰਿਪੋਰਟ ਦਿਓ।" },
      es: { text: "Tengo seguro médico. Por favor, deme un recibo detallado y un informe médico." },
      fr: { text: "J’ai une assurance médicale. Veuillez fournir une facture détaillée et un compte rendu." },
      de: { text: "Ich habe eine Krankenversicherung. Bitte geben Sie mir eine detaillierte Rechnung." },
      ja: { text: "医療保険に加入しています。詳細な領収書と診断書をお願いします。" },
    },
  },
  {
    id: "call-embassy",
    category: "Insurance & Admin",
    en: "Please help me reach my emergency contact or family member.",
    translations: {
      en: { text: "Please help me reach my emergency contact or family member." },
      hi: { text: "कृपया मेरे आपातकालीन संपर्क या परिवार के सदस्य से संपर्क करने में मदद करें।" },
      bn: { text: "অনুগ্রহ করে আমার জরুরি যোগাযোগ বা পরিবারের সদস্যের সাথে যোগাযোগ করতে সাহায্য করুন।" },
      te: { text: "దయచేసి నా అత్యవసర సంప్రదింపు వ్యక్తి లేదా కుటుంబానికి ఫోన్ చేయడంలో సహాయపడండి." },
      mr: { text: "कृपया माझ्या आपत्कालीन संपर्काशी किंवा कुटुंबातील सदस्याशी संपर्क साधण्यास मदत करा." },
      ta: { text: "தயவுசெய்து எனது அவசர தொடர்பு அல்லது குடும்ப உறுப்பினரைத் தொடர்புகொள்ள உதவவும்." },
      ur: { text: "براہ کرم میرے ایمرجنسی رابطہ یا خاندان کے فرد سے رابطہ کرنے میں مدد کریں۔" },
      gu: { text: "કૃપા કરીને મારા ઇમરજન્સી સંપર્ક અથવા પરિવારના સભ્યનો સંપર્ક કરવામાં મદદ કરો." },
      kn: { text: "ದಯವಿಟ್ಟು ನನ್ನ ತುರ್ತು ಸಂಪರ್ಕ ಅಥವಾ ಕುಟುಂಬದವರನ್ನು ಸಂಪರ್ಕಿಸಲು ಸಹಾಯ ಮಾಡಿ." },
      ml: { text: "ദയവായി എന്റെ അടിയന്തര ബന്ധപ്പെടൽ നമ്പറിലേക്കോ കുടുംബാംഗത്തെയോ വിളിക്കാൻ സഹായിക്കുക." },
      pa: { text: "ਕਿਰਪਾ ਕਰਕੇ ਮੇਰੇ ਐਮਰਜੈਂਸੀ ਸੰਪਰਕ ਜਾਂ ਪਰਿਵਾਰਕ ਮੈਂਬਰ ਨਾਲ ਸੰਪਰਕ ਕਰਨ ਵਿੱਚ ਮਦਦ ਕਰੋ।" },
      es: { text: "Por favor ayúdeme a contactar a mi contacto de emergencia o familiar." },
      fr: { text: "Veuillez m’aider à contacter mon proche d’urgence." },
      de: { text: "Bitte helfen Sie mir, meinen Notfallkontakt zu erreichen." },
      ja: { text: "緊急連絡先または家族への連絡を手伝ってください。" },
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
> = Object.fromEntries(
  Object.entries(TRANSLATIONS).map(([lang, bundle]) => [
    lang,
    {
      overview: bundle.nav.overview,
      travelAid: bundle.nav.travelAid,
      scheduling: bundle.nav.scheduling,
      careNetwork: bundle.nav.careNetwork,
      clinical: bundle.nav.clinical,
      dataSearch: bundle.nav.dataSearch,
      workspace: bundle.nav.workspace,
      aiAssistant: bundle.nav.aiAssistant,
      signOut: bundle.nav.signOut,
    },
  ]),
) as Record<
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
>;
