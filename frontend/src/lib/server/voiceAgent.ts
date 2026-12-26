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
      type: "create_reminder";
      title: string;
      dueText: string;
      kind: "medicine" | "appointment" | "water" | "checkup" | "general";
      requiresConfirm: boolean;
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
    gu: { text: "નજીકમાં દવાની દુકાન ક્યાં છે?", phonetic: "Najikma dawani dukan kyan chhe?" },
    kn: { text: "ಹತ್ತಿರದ ಮೆಡಿಕಲ್ ಶಾಪ್ ಎಲ್ಲಿದೆ?", phonetic: "Hattirada medical shop ellide?" },
    ml: { text: "അടുത്ത് മെഡിക്കൽ ഷോപ്പ് എവിടെയാണ്?", phonetic: "Aduthu medical shop evideyaanu?" },
    es: { text: "¿Dónde está la farmacia más cercana?", phonetic: "" },
    fr: { text: "Où est la pharmacie la plus proche ?", phonetic: "" },
  },
  "difficulty breathing": {
    hi: { text: "मुझे सांस लेने में तकलीफ हो रही है।", phonetic: "Mujhe saans lene mein takleef ho rahi hai." },
    bn: { text: "আমার শ্বাস নিতে কষ্ট হচ্ছে।", phonetic: "Amar shash nite koshto hochhe." },
    ta: { text: "எனக்கு மூச்சு விட சிரமமாக உள்ளது.", phonetic: "Enakku moochu vida siramamaaga ulladhu." },
    te: { text: "నాకు శ్వాస తీసుకోవడం కష్టంగా ఉంది.", phonetic: "Naaku shwaasa teesukovadam kashtanga undi." },
    mr: { text: "मला श्वास घ्यायला त्रास होत आहे.", phonetic: "Mala shwas ghyayla tras hot ahe." },
    gu: { text: "મને શ્વાસ લેવામાં તકલીફ થાય છે.", phonetic: "Mane shwas levama taklif thay chhe." },
    kn: { text: "ನನಗೆ ಉಸಿರಾಡಲು ತೊಂದರೆಯಾಗುತ್ತಿದೆ.", phonetic: "Nanage usiraadalu tondareyaaguttide." },
    ml: { text: "എനിക്ക് ശ്വസിക്കാൻ ബുദ്ധിമുട്ടുണ്ട്.", phonetic: "Enikku shwasikkan buddhimuttund." },
    es: { text: "Tengo dificultad para respirar.", phonetic: "" },
    fr: { text: "J'ai du mal à respirer.", phonetic: "" },
  },
  "allergic to penicillin": {
    hi: { text: "मुझे पेनिसिलिन से एलर्जी है।", phonetic: "Mujhe penicillin se allergy hai." },
    bn: { text: "আমার পেনিসিলিনে অ্যালার্জি আছে।", phonetic: "Amar penicilline allergy ache." },
    ta: { text: "எனக்கு பென்சிலின் மருந்துக்கு ஒவ்வாமை உள்ளது.", phonetic: "Enakku penicillin marundhukku ovvaamai ulladhu." },
    te: { text: "నాకు పెన్సిలిన్ అంటే అలర్జీ ఉంది.", phonetic: "Naaku penicillin ante allergy undi." },
    mr: { text: "मला पेनिसिलिनची ॲलर्जी आहे.", phonetic: "Mala penicillinchi allergy ahe." },
    gu: { text: "મને પેનિસિલિનથી એલર્જી છે.", phonetic: "Mane penicillin-thi allergy chhe." },
    kn: { text: "ನನಗೆ ಪೆನಿಸಿಲಿನ್ ಅಲರ್ಜಿ ಇದೆ.", phonetic: "Nanage penicillin allergy ide." },
    ml: { text: "എനിക്ക് പെൻസിലിൻ അലർജിയുണ്ട്.", phonetic: "Enikku penicillin allergiyund." },
    es: { text: "Soy alérgico a la penicilina.", phonetic: "" },
    fr: { text: "Je suis allergique à la pénicilline.", phonetic: "" },
  },
  "blood pressure medicine": {
    hi: { text: "मैं रोज़ सुबह ब्लड प्रेशर की दवा लेता हूँ।", phonetic: "Main roz subah blood pressure ki dawa leta hoon." },
    bn: { text: "আমি প্রতিদিন সকালে রক্তচাপের ওষুধ খাই।", phonetic: "Ami protidin shokale roktochaper oshudh khai." },
    ta: { text: "நான் தினமும் காலையில் ரத்த அழுத்த மாத்திரை எடுத்துக்கொள்கிறேன்.", phonetic: "Naan dhinamum kaalaiyil ratha azhutha maathirai eduthukkolgiren." },
    te: { text: "నేను ప్రతిరోజు ఉదయం బీపీ మందు వేసుకుంటాను.", phonetic: "Nenu pratiroju udayam BP mandu vesukuntanu." },
    mr: { text: "मी रोज सकाळी रक्तदाबाची गोळी घेतो.", phonetic: "Mi roj sakali raktadabachi goli gheto." },
    es: { text: "Tomo medicina para la presión arterial todas las mañanas.", phonetic: "" },
    fr: { text: "Je prends un médicament contre la tension chaque matin.", phonetic: "" },
  },
  "call my family emergency contact": {
    hi: { text: "कृपया मेरे परिवार के आपातकालीन नंबर पर कॉल करें।", phonetic: "Kripya mere parivar ke aapatkaleen number par call karein." },
    bn: { text: "দয়া করে আমার পরিবারের জরুরি নম্বরে ফোন করুন।", phonetic: "Doya kore amar poribarer joruri nombore phone korun." },
    ta: { text: "தயவுசெய்து என் குடும்ப அவசரத் தொடர்பை அழையுங்கள்.", phonetic: "Dhayavuseydhu en kudumba avasara thodarpai azhaiyungal." },
    te: { text: "దయచేసి నా కుటుంబ అత్యవసర నంబర్‌కు కాల్ చేయండి.", phonetic: "Dayachesi naa kutumba atyavasara number-ku call cheyandi." },
    mr: { text: "कृपया माझ्या कुटुंबाच्या आपत्कालीन क्रमांकावर कॉल करा.", phonetic: "Kripya majhya kutumbachya aapatkaleen kramankavar call kara." },
    es: { text: "Por favor, llame a mi contacto de emergencia familiar.", phonetic: "" },
    fr: { text: "Veuillez appeler mon contact d'urgence familial.", phonetic: "" },
  },
  "write down my medicine dose": {
    hi: { text: "कृपया मेरी दवा की खुराक साफ़-साफ़ लिख दीजिए।", phonetic: "Kripya meri dawa ki khurak saaf-saaf likh dijiye." },
    bn: { text: "দয়া করে আমার ওষুধের মাত্রা পরিষ্কার করে লিখে দিন।", phonetic: "Doya kore amar oshudher matra porishkar kore likhe din." },
    ta: { text: "என் மருந்தின் அளவைத் தெளிவாக எழுதித் தர முடியுமா?", phonetic: "En marundhin alavai thelivaaga ezhudhi thara mudiyumaa?" },
    te: { text: "దయచేసి నా మందుల మోతాదును స్పష్టంగా రాయగలరా?", phonetic: "Dayachesi naa mandula motadunu spashtanga rayagalara?" },
    mr: { text: "कृपया माझ्या औषधाचे प्रमाण स्पष्टपणे लिहून द्या.", phonetic: "Kripya majhya aushadhache praman spashtapane lihun dya." },
    es: { text: "¿Puede escribir claramente la dosis de mi medicamento?", phonetic: "" },
    fr: { text: "Pouvez-vous écrire clairement la dose de mon médicament ?", phonetic: "" },
  },
  "after food": {
    hi: { text: "कृपया यह गोली खाना खाने के बाद लें।", phonetic: "Kripya yah goli khana khane ke baad lein." },
    ta: { text: "சாப்பிட்ட பிறகு இந்த மாத்திரையை எடுத்துக்கொள்ளுங்கள்.", phonetic: "Saappitta piragu indha maathiraiyai eduthukkollungal." },
    te: { text: "భోజనం తర్వాత ఈ మాత్ర వేసుకోండి.", phonetic: "Bhojanam tarvata ee matra vesukondi." },
    bn: { text: "খাবার পরে এই ওষুধটি খাবেন।", phonetic: "Khabar pore ei oshudhti khaben." },
    mr: { text: "ही गोळी जेवणानंतर घ्या.", phonetic: "Hi goli jevananantar ghya." },
    es: { text: "Tome esta pastilla después de comer.", phonetic: "" },
    fr: { text: "Prenez ce comprimé après le repas.", phonetic: "" },
  },
  "fever": {
    hi: { text: "मुझे बुखार है।", phonetic: "Mujhe bukhaar hai." },
    bn: { text: "আমার জ্বর হয়েছে।", phonetic: "Amar jor hoyeche." },
    ta: { text: "எனக்கு காய்ச்சல் உள்ளது.", phonetic: "Enakku kaaichal ulladhu." },
    te: { text: "నాకు జ్వరం ఉంది.", phonetic: "Naaku jwaram undi." },
    mr: { text: "मला ताप आला आहे.", phonetic: "Mala taap aala ahe." },
    es: { text: "Tengo fiebre.", phonetic: "" },
    fr: { text: "J'ai de la fièvre.", phonetic: "" },
  },
  "headache": {
    hi: { text: "मेरे सिर में दर्द है।", phonetic: "Mere sir mein dard hai." },
    bn: { text: "আমার মাথাব্যথা হচ্ছে।", phonetic: "Amar mathabyatha hochhe." },
    ta: { text: "எனக்கு தலைவலி உள்ளது.", phonetic: "Enakku thalaivali ulladhu." },
    te: { text: "నాకు తలనొప్పిగా ఉంది.", phonetic: "Naaku talanoppiga undi." },
    mr: { text: "माझ्या डोक्यात दुखत आहे.", phonetic: "Majhya dokyat dukhat ahe." },
    es: { text: "Tengo dolor de cabeza.", phonetic: "" },
    fr: { text: "J'ai mal à la tête.", phonetic: "" },
  },
  "water": {
    hi: { text: "कृपया मुझे पीने का पानी दीजिए।", phonetic: "Kripya mujhe peene ka paani dijiye." },
    bn: { text: "দয়া করে খাবার জল দিন।", phonetic: "Doya kore khabar jol din." },
    ta: { text: "தயவுசெய்து குடிக்கத் தண்ணீர் கொடுங்கள்.", phonetic: "Dhayavuseydhu kudikka thanneer kodungal." },
    te: { text: "దయచేసి తాగడానికి నీళ్లు ఇవ్వండి.", phonetic: "Dayachesi thaagadaniki neellu ivvandi." },
    mr: { text: "कृपया पिण्याचे पाणी द्या.", phonetic: "Kripya pinyache paani dya." },
    es: { text: "Necesito agua, por favor.", phonetic: "" },
    fr: { text: "J'ai besoin d'eau s'il vous plaît.", phonetic: "" },
  },
  "thank you": {
    hi: { text: "धन्यवाद।", phonetic: "Dhanyavaad." },
    bn: { text: "ধন্যবাদ।", phonetic: "Dhonyobad." },
    ta: { text: "நன்றி.", phonetic: "Nandri." },
    te: { text: "ధన్యవాదాలు.", phonetic: "Dhanyavaadaalu." },
    mr: { text: "धन्यवाद.", phonetic: "Dhanyavaad." },
    es: { text: "Gracias.", phonetic: "" },
    fr: { text: "Merci.", phonetic: "" },
  },
  "allergy": {
    hi: { text: "मुझे इस दवा से एलर्जी है।", phonetic: "Mujhe is dawa se allergy hai." },
    ta: { text: "எனக்கு இந்த மருந்துக்கு ஒவ்வாமை உள்ளது.", phonetic: "Enakku indha marundhukku ovvaamai ulladhu." },
    te: { text: "నాకు ఈ మందు అంటే అలర్జీ ఉంది.", phonetic: "Naaku ee mandu ante allergy undi." },
    bn: { text: "এই ওষুধে আমার অ্যালার্জি আছে।", phonetic: "Ei oshudhe amar allergy ache." },
    mr: { text: "मला या औषधाची ॲलर्जी आहे.", phonetic: "Mala ya aushadhachi allergy ahe." },
    es: { text: "Tengo alergia a este medicamento.", phonetic: "" },
    fr: { text: "Je suis allergique à ce médicament.", phonetic: "" },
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
// Common phonetic & native-script aliases across all 22 Indian + 4 global languages
Object.assign(LANG_ALIASES, {
  hindi: "hi", "हिंदी": "hi", "हिन्दी": "hi", hinglish: "hi",
  bengali: "bn", bangla: "bn", "বাংলা": "bn",
  marathi: "mr", "मराठी": "mr",
  tamil: "ta", "தமிழ்": "ta", tamizh: "ta",
  telugu: "te", "తెలుగు": "te",
  gujarati: "gu", "ગુજરાતી": "gu",
  kannada: "kn", "ಕನ್ನಡ": "kn", kanada: "kn",
  malayalam: "ml", "മലയാളം": "ml",
  punjabi: "pa", "ਪੰਜਾਬੀ": "pa", panjabi: "pa",
  urdu: "ur", "اردو": "ur",
  odia: "or", oriya: "or", "ଓଡ଼ିଆ": "or",
  assamese: "as", "অসমীয়া": "as", asamiya: "as",
  maithili: "mai", "मैथिली": "mai",
  santali: "sat", "संताली": "sat", "ᱥᱟᱱᱛᱟᱲᱤ": "sat",
  kashmiri: "ks", "کٲشُر": "ks", "कश्मीरी": "ks",
  nepali: "ne", "नेपाली": "ne",
  konkani: "kok", "कोंकणी": "kok",
  sindhi: "sd", "سنڌي": "sd", "सिंधी": "sd",
  dogri: "doi", "डोगरी": "doi",
  manipuri: "mni", meitei: "mni", meiteilon: "mni", "মৈতৈলোন্": "mni",
  bodo: "brx", "बड़ो": "brx", "बोड़ो": "brx",
  sanskrit: "sa", "संस्कृत": "sa", "संस्कृतम्": "sa",
  english: "en", angrezi: "en", "अंग्रेजी": "en", "अंग्रेज़ी": "en",
  spanish: "es", french: "fr", german: "de", japanese: "ja",
});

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
    /(?:translate|how (?:do|to) (?:i |you )?say)\s+(.+?)\s+(?:to|in|into)\s+([a-zA-Z\u0600-\u0DFF\u1C50-\u1C7F\uABC0-\uABFF\s]+)\??$/i
  );
  if (plainMatch) {
    const target = matchLanguageFromText(plainMatch[2]) || defaultTarget;
    const cleaned = plainMatch[1].replace(/^["'“”]|["'“”]$/g, "").trim();
    if (cleaned) return { textToTranslate: cleaned, targetLang: target };
  }

  // Hinglish / Hindi translate intent: "I need a doctor ko Hindi mein batao"
  const hinglishMatch = trimmed.match(
    /^(.+?)\s+(?:ko|को)\s+([a-zA-Z\u0600-\u0DFF\s]+?)\s+(?:mein|me|में)\s+(?:translate|anuvad|anuvadh|batao|bolo|अनुवाद|बताओ|बोलो)/i
  );
  if (hinglishMatch) {
    const target = matchLanguageFromText(hinglishMatch[2]) || defaultTarget;
    const cleaned = hinglishMatch[1].replace(/^["'“”]|["'“”]$/g, "").trim();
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
    path: "/health-card",
    label: "QR Health Card",
    keywords: ["qr health card", "health card", "my qr", "qr card", "hospital card", "show card", "क्यूआर कार्ड", "हेल्थ कार्ड", "qr dikhao", "card dikhao"],
  },
  {
    path: "/travel-kit",
    label: "Emergency Card",
    keywords: ["emergency card", "travel kit", "travel aid", "phrasebook", "offline card", "emergency page", "show doctor", "इमरजेंसी कार्ड", "emergency dikhao"],
  },
  {
    path: "/care-network",
    label: "Find Hospitals",
    keywords: ["care network", "hospital map", "clinic map", "open map", "हॉस्पिटल मैप", "map dikhao"],
  },
  {
    path: "/scheduling",
    label: "Appointments",
    keywords: ["appointment", "appointments", "schedule", "scheduling", "book visit", "calendar", "booking", "अपॉइंटमेंट", "booking dikhao"],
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
    path: "/legal",
    label: "Terms & Privacy",
    keywords: ["terms", "privacy policy", "privacy", "legal", "नियम", "गोपनीयता"],
  },
  {
    path: "/profile",
    label: "My Health Profile",
    keywords: ["my profile", "my health", "health profile", "health survey", "facility profile", "invite code", "invite codes", "settings", "account", "प्रोफाइल", "मेरी सेहत", "profile dikhao"],
  },
  {
    path: "/assistant",
    label: "Voice & Assistant",
    keywords: ["full assistant", "full chat", "open assistant", "voice translator", "open translator"],
  },
  {
    path: "/",
    label: "Home",
    keywords: ["go home", "open home", "dashboard", "home page", "main screen", "doctor desk", "hospital center", "होम", "डैशबोर्ड"],
  },
];

export interface DeterministicAgentResult {
  handled: boolean;
  reply: string;
  spokenReply: string;
  speakLang?: string;
  actions: AgentAction[];
}

const EMERGENCY_RE =
  /(?:\b(?:chest pain|heart attack|can'?t breathe|cannot breathe|difficulty breathing|stroke|heavy bleeding|severe bleeding|unconscious|call 112|call 108|call ambulance|ambulance|seene mein dard|chhati mein dard|saans nahi aa rahi|dil ka daura|behosh|ambulance bulao|buke byatha|nenju vali|chaati noppi|chhatit dukhat|khoon beh raha)\b|सीने में दर्द|छाती में दर्द|सांस नहीं आ रही|सांस लेने में तकलीफ|दिल का दौरा|एम्बुलेंस|बेहोश|खून बह रहा|বুকে ব্যথা|শ্বাস নিতে কষ্ট|অ্যাম্বুলেন্স|நெஞ்சு வலி|மூச்சு விட முடியவில்லை|ஆம்புலன்ஸ்|ఛాతీ నొప్పి|శ్వాస తీసుకోవడం కష్టం|అంబులెన్స్|छातीत दुखत|श्वास घ्यायला त्रास|रुग्णवाहिका|છાતીમાં દુખાવો|શ્વાસ લેવામાં તકલીફ|ಎದೆ ನೋವು|ಉಸಿರಾಡಲು ತೊಂದರೆ|ಆಂಬ್ಯುಲೆನ್ಸ್|നെഞ്ചുവേദന|ശ്വസിക്കാൻ ബുദ്ധിമുട്ട്|ആംബുലൻസ്|ਛਾਤੀ ਵਿੱਚ ਦਰਦ|ਸਾਹ ਨਹੀਂ ਆ ਰਿਹਾ|ਐਂਬੂਲੈਂਸ|سینے میں درد|سانس نہیں آ رہی|ایمبولینس)/i;

const EMERGENCY_NATIVE_REPLIES: Record<string, { reply: string; spoken: string }> = {
  hi: {
    reply: "आपात स्थिति में कृपया तुरंत **112** या **108** पर कॉल करें। शांत होकर बैठ जाएं और पास के किसी व्यक्ति को साथ रखें। नीचे **112** कॉल बटन दबाएं।",
    spoken: "आपात स्थिति में कृपया तुरंत 112 या 108 पर कॉल करें। शांत होकर बैठ जाएं।",
  },
  bn: {
    reply: "জরুরি অবস্থায় অনুগ্রহ করে অবিলম্বে **112** বা **108**-এ কল করুন। শান্ত হয়ে বসুন এবং কাছের কাউকে পাশে রাখুন।",
    spoken: "জরুরি অবস্থায় অনুগ্রহ করে অবিলম্বে 112 বা 108-এ কল করুন।",
  },
  ta: {
    reply: "அவசரநிலையில் உடனடியாக **112** அல்லது **108** எண்ணிற்கு அழைக்கவும். அமைதியாக உட்கார்ந்து அருகில் உள்ளவரின் உதவியை நாடவும்.",
    spoken: "அவசரநிலையில் உடனடியாக 112 அல்லது 108 எண்ணிற்கு அழைக்கவும்.",
  },
  te: {
    reply: "అత్యవసర పరిస్థితిలో వెంటనే **112** లేదా **108**కు కాల్ చేయండి. ప్రశాంతంగా కూర్చుని దగ్గరలోని వారిని సహాయం అడగండి.",
    spoken: "అత్యవసర పరిస్థితిలో వెంటనే 112 లేదా 108కు కాల్ చేయండి.",
  },
  mr: {
    reply: "आपत्कालीन परिस्थितीत कृपया लगेच **112** किंवा **108** वर कॉल करा. शांत बसा आणि जवळच्या व्यक्तीची मदत घ्या.",
    spoken: "आपत्कालीन परिस्थितीत कृपया लगेच 112 किंवा 108 वर कॉल करा.",
  },
  gu: {
    reply: "કટોકટીમાં કૃપા કરીને તરત જ **112** અથવા **108** પર કૉલ કરો. શાંતિથી બેસો અને નજીકના કોઈની મદદ લો.",
    spoken: "કટોકટીમાં કૃપા કરીને તરત જ 112 અથવા 108 પર કૉલ કરો.",
  },
  kn: {
    reply: "ತುರ್ತು ಪರಿಸ್ಥಿತಿಯಲ್ಲಿ ತಕ್ಷಣ **112** ಅಥವಾ **108**ಗೆ ಕರೆ ಮಾಡಿ. ಶಾಂತವಾಗಿ ಕುಳಿತು ಹತ್ತಿರದವರ ಸಹಾಯ ಪಡೆಯಿರಿ.",
    spoken: "ತುರ್ತು ಪರಿಸ್ಥಿತಿಯಲ್ಲಿ ತಕ್ಷಣ 112 ಅಥವಾ 108ಗೆ ಕರೆ ಮಾಡಿ.",
  },
  ml: {
    reply: "അടിയന്തിര സാഹചര്യത്തിൽ ഉടൻ **112** അല്ലെങ്കിൽ **108**-ൽ വിളിക്കുക. ശാന്തമായി ഇരിക്കുക.",
    spoken: "അടിയന്തിര സാഹചര്യത്തിൽ ഉടൻ 112 അല്ലെങ്കിൽ 108-ൽ വിളിക്കുക.",
  },
  pa: {
    reply: "ਐਮਰਜੈਂਸੀ ਵਿੱਚ ਕਿਰਪਾ ਕਰਕੇ ਤੁਰੰਤ **112** ਜਾਂ **108** ਤੇ ਕਾਲ ਕਰੋ। ਸ਼ਾਂਤ ਹੋ ਕੇ ਬੈਠ ਜਾਓ।",
    spoken: "ਐਮਰਜੈਂਸੀ ਵਿੱਚ ਕਿਰਪਾ ਕਰਕੇ ਤੁਰੰਤ 112 ਜਾਂ 108 ਤੇ ਕਾਲ ਕਰੋ।",
  },
  ur: {
    reply: "ہنگامی صورتحال میں براہ کرم فوراً **112** یا **108** پر کال کریں۔ پرسکون ہو کر بیٹھ جائیں۔",
    spoken: "ہنگامی صورتحال میں براہ کرم فوراً 112 یا 108 پر کال کریں۔",
  },
};

function detectLocalScript(raw: string): string | null {
  if (/[\u0900-\u097F]/.test(raw)) {
    return /ळ|आहे|नाही|माझे/.test(raw) ? "mr" : "hi";
  }
  if (/[\u0980-\u09FF]/.test(raw)) return "bn";
  if (/[\u0A00-\u0A7F]/.test(raw)) return "pa";
  if (/[\u0A80-\u0AFF]/.test(raw)) return "gu";
  if (/[\u0B80-\u0BFF]/.test(raw)) return "ta";
  if (/[\u0C00-\u0C7F]/.test(raw)) return "te";
  if (/[\u0C80-\u0CFF]/.test(raw)) return "kn";
  if (/[\u0D00-\u0D7F]/.test(raw)) return "ml";
  if (/[\u0600-\u06FF]/.test(raw)) return "ur";
  return null;
}

export function runDeterministicAgent(input: {
  message: string;
  portal: AgentPortal;
  preferredLanguage: AppLanguage;
  targetLanguage: AppLanguage;
  health?: HealthSnapshotInput;
}): DeterministicAgentResult {
  const raw = input.message.trim();
  const lower = raw.toLowerCase();
  const actions: AgentAction[] = [];
  const scriptLang = detectLocalScript(raw);

  // 1. Emergency detection (highest priority, English + Hinglish + Indic scripts!)
  if (EMERGENCY_RE.test(raw)) {
    let emLang = scriptLang || input.preferredLanguage;
    if (!EMERGENCY_NATIVE_REPLIES[emLang] && /\b(seene mein|chhati mein|saans nahi|dil ka daura|behosh|ambulance bulao)\b/i.test(lower)) {
      emLang = "hi";
    }
    const nativeHit = EMERGENCY_NATIVE_REPLIES[emLang];
    const reply =
      nativeHit?.reply ||
      "If this is an emergency, please call **112** or **108** right away (or **911** in the US/Canada). Sit down safely and ask someone nearby to stay with you. Tap the button below to call **112** immediately, or open your Emergency Card.";
    const spokenReply =
      nativeHit?.spoken ||
      "If this is an emergency, please call 112 or 108 right away. Sit down safely and stay with someone. I have placed a quick call button on your screen.";
    return {
      handled: true,
      reply,
      spokenReply,
      speakLang: nativeHit ? emLang : "en",
      actions: [
        { type: "call_emergency", number: "112", requiresConfirm: true, label: "Call Emergency 112" },
        { type: "navigate", path: "/travel-kit", label: "Open Emergency Card" },
      ],
    };
  }

  // 2. Sign out intent
  if (/\b(sign ?out|log ?out|logout)\b|लॉग आउट|साइन आउट/i.test(lower)) {
    return {
      handled: true,
      reply: "I can sign you out safely. Tap **Confirm** below whenever you are ready.",
      spokenReply: "Tap confirm on your screen if you would like me to sign you out.",
      actions: [{ type: "sign_out", requiresConfirm: true, label: "Sign Out" }],
    };
  }

  // 2b. Reminder automation (medicine / appointment / water — English + Hinglish/Hindi)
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
      handled: true,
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

  const hinglishRem = raw.match(
    /(?:(.+?)\s+(?:ki\s+)?(?:yaad dila(?:na|o|do)|reminder lagao)|(.+?)\s+(?:याद दिलाना|याद दिलाओ|रिमाइंडर लगाओ))/i
  );
  if (hinglishRem) {
    const body = (hinglishRem[1] || hinglishRem[2] || "").trim().replace(/[.,।]+$/, "");
    if (body) {
      const timeMatch = body.match(
        /((?:subah|dopahar|shaam|raat|kal|सुबह|दोपहर|शाम|रात|कल)\s*[0-9]{0,2}(?::[0-9]{2})?\s*(?:baje|बजे|am|pm)?|[0-9]{1,2}(?::[0-9]{2})?\s*(?:baje|बजे|am|pm))/i
      );
      const dueText = timeMatch ? timeMatch[0].trim() : "Today";
      let title = (timeMatch ? body.replace(timeMatch[0], "").trim().replace(/[ ,.-]+$/, "") : body) || body;
      title = title.replace(/\b(?:mujhe|muze|मुझे)\b/gi, "").trim().slice(0, 140) || body.slice(0, 140);
      const kind: "medicine" | "appointment" | "water" | "general" =
        /paani|water|पानी/i.test(body) ? "water" : /doctor|visit|appointment|डॉक्टर/i.test(body) ? "appointment" : "medicine";
      return {
        handled: true,
        reply: `रिमाइंडर तैयार है — **"${title}"** (${dueText}). सेव करने के लिए नीचे **Confirm** दबाएं।`,
        spokenReply: `${title} का रिमाइंडर सेव करने के लिए नीचे कन्फर्म दबाएं।`,
        speakLang: "hi",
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
  }

  // 3. Language switching intent (English + Hinglish + Indic scripts)
  const wantsLangSwitch =
    (/\b(switch|change|set|speak|use)\b.*\b(language|to|in)\b/i.test(lower) && !lower.includes("translate")) ||
    (/\b(mein|me|la|lo|te)\s+(bolo|bol|baat|batao|badlo|pesu|maatlaadu|change|karo)\b/i.test(lower) && !lower.includes("translate")) ||
    /(में बदल|में बोल|भाषा बदल|தமிழுக்கு மாற்று|తెలుగులో మార్చు|বাংলায় বদলাও)/.test(raw) ||
    /^(hindi|tamil|telugu|bengali|bangla|marathi|gujarati|kannada|malayalam|punjabi|urdu|odia|assamese|nepali|english|spanish|french|german|japanese)$/i.test(lower);

  if (wantsLangSwitch) {
    const langMatch = matchLanguageFromText(raw);
    if (langMatch) {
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
        speakLang: "en",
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

  // 5. Read user's OWN health summary aloud (English + Hinglish + Indic)
  if (
    /(?:\b(?:my blood group|blood type|mera blood group|my allerg(?:y|ies)|meri allergy|allerg(?:y|ies)|my medicine(?:s)?|meri dawa|my medication(?:s)?|my emergency contact|read my health|health summary)\b|मेरा ब्लड ग्रुप|मेरी एलर्जी|मेरी दवा|मेरा स्वास्थ्य|রক্তের গ্রুপ|என் இரத்த வகை|నా బ్లడ్ గ్రూప్)/i.test(
      raw
    )
  ) {
    const h = input.health || {};
    const parts: string[] = [];
    if (/blood|ब्लड|রক্ত|இரத்த|బ్లడ్/i.test(raw)) {
      parts.push(h.bloodGroup ? `Your blood group is ${h.bloodGroup}.` : "You have not added your blood group yet.");
    } else if (/allerg|एलर्जी|অ্যালার্জি|ஒவ்வாமை|అలర్జీ/i.test(raw)) {
      parts.push(h.allergies ? `Your listed allergies are: ${h.allergies}.` : "You have no allergies listed.");
    } else if (/medicine|medication|dawa|दवा|ওষুধ|மருந்து|మందు/i.test(raw)) {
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

  // 8. Navigation commands (strictly role-checked! English + Hinglish + Hindi)
  const wantsNav = /\b(open|go to|show|take me|navigate|find|bring up|launch|visit|dikhao|kholo)\b|खोलो|दिखाओ|जाओ/i.test(raw);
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
  if (/\b(live voice|voice call|talk live|start talking|call mode)\b|लाइव बात|बोलकर बात/i.test(raw)) {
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
      "/health-card",
      "/travel-kit",
      "/scheduling",
      "/care-network",
      "/assistant",
      "/voice",
      "/legal",
    ]);
    const allowedStaffPaths = new Set([
      ...allowedPatientPaths,
      "/patients",
      "/clinical",
    ]);
    const basePath = action.path.split("?")[0] || action.path;
    const ok =
      portal === "patient"
        ? allowedPatientPaths.has(basePath)
        : allowedStaffPaths.has(basePath);
    return ok ? action : null;
  }
  if (action.type === "set_language") {
    return ALL_LANGUAGES.some((l) => l.code === action.code) ? action : null;
  }
  return action;
}
