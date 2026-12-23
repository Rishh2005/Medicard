import type { AppLanguage } from "./languages";

export interface UiTranslations {
  nav: {
    overview: string;
    profile: string;
    travelAid: string;
    scheduling: string;
    careNetwork: string;
    clinical: string;
    dataSearch: string;
    workspace: string;
    aiAssistant: string;
    signOut: string;
    workspaceLabel: string;
  };
  status: {
    online: string;
    offline: string;
    checking: string;
    operational: string;
    unavailable: string;
    doctorPortal: string;
    hospitalPortal: string;
    language: string;
  };
  auth: {
    brandTag: string;
    heroHeadline: string;
    heroBody: string;
    welcome: string;
    signInTitle: string;
    signUpTitle: string;
    signInSubtitle: string;
    signUpSubtitle: string;
    doctorTab: string;
    hospitalTab: string;
    doctorDesc: string;
    hospitalDesc: string;
    continueGoogle: string;
    signUpGoogle: string;
    orUseEmail: string;
    signInTab: string;
    createAccountTab: string;
    emailOrUser: string;
    emailLabel: string;
    passwordLabel: string;
    confirmPassword: string;
    fullName: string;
    hospitalName: string;
    specialization: string;
    facilityType: string;
    licenseNumber: string;
    regNumber: string;
    phone: string;
    emergencyPhone: string;
    city: string;
    state: string;
    signInSubmit: string;
    signUpSubmit: string;
    advancedKeyToggle: string;
    identityKeyLabel: string;
    verifySignIn: string;
    travelerOffline: string;
    securityNote: string;
    passwordMismatch: string;
    verifying: string;
    creatingAccount: string;
  };
  overview: {
    eyebrow: string;
    title: string;
    subtitle: string;
    bannerTitle: string;
    bannerBody: string;
    scheduling: string;
    careWorkflows: string;
    aiAssistant: string;
    navEyebrow: string;
    navTitle: string;
    openScheduling: string;
    openClinical: string;
    openProfile: string;
    launchAssistant: string;
    recentWorkflows: string;
    pinnedItems: string;
  };
  profile: {
    eyebrow: string;
    title: string;
    subtitle: string;
    accountDetails: string;
    professionalDetails: string;
    facilityDetails: string;
    contactLocation: string;
    preferences: string;
    saveBtn: string;
    savingBtn: string;
    savedMsg: string;
    completion: string;
    fullName: string;
    accountType: string;
    specialization: string;
    licenseNumber: string;
    regNumber: string;
    department: string;
    experienceYears: string;
    consultationFee: string;
    shiftHours: string;
    facilityName: string;
    facilityType: string;
    bedCount: string;
    icuBeds: string;
    departments: string;
    insuranceAccepted: string;
    languagesSpoken: string;
    phone: string;
    emergencyPhone: string;
    address: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
    website: string;
    bio: string;
    defaultLanguage: string;
    syncNote: string;
  };
  travel: {
    eyebrow: string;
    title: string;
    subtitle: string;
    findClinics: string;
    destCountry: string;
    appLanguage: string;
    localTime: string;
    deviceTime: string;
    ambulance: string;
    police: string;
    fire: string;
    helpline: string;
    currency: string;
    phrasebookTitle: string;
    phrasebookSub: string;
    allCategories: string;
    copy: string;
    copied: string;
    show: string;
    cardTitle: string;
    cardSub: string;
    saveDevice: string;
    savedOffline: string;
    copySummary: string;
    clear: string;
    done: string;
    fullName: string;
    bloodType: string;
    homeCountry: string;
    passportLast4: string;
    allergies: string;
    medications: string;
    emergencyName: string;
    emergencyPhone: string;
    insurerName: string;
    policyNumber: string;
    insurerPhone: string;
    guidanceSuffix: string;
  };
}

const EN: UiTranslations = {
  nav: {
    overview: "Overview",
    profile: "Profile",
    travelAid: "Traveler aid",
    scheduling: "Scheduling",
    careNetwork: "Care network",
    clinical: "Clinical & identity",
    dataSearch: "Data & search",
    workspace: "Workspace",
    aiAssistant: "AI assistant",
    signOut: "Sign out",
    workspaceLabel: "Care workspace",
  },
  status: {
    online: "Online",
    offline: "Offline mode",
    checking: "Checking",
    operational: "Available",
    unavailable: "Unavailable",
    doctorPortal: "Doctor",
    hospitalPortal: "Hospital",
    language: "Language",
  },
  auth: {
    brandTag: "Healthcare Coordination",
    heroHeadline: "Coordinated care for doctors, hospitals, and patients across India.",
    heroBody: "Manage appointments, multilingual patient records, emergency travel kits, and hospital teams from one secure clinical workspace.",
    welcome: "Welcome to MediCard",
    signInTitle: "Sign in to MediCard",
    signUpTitle: "Create your MediCard account",
    signInSubtitle: "Select Doctor or Hospital to access your workspace.",
    signUpSubtitle: "Register your clinical or hospital account in under a minute.",
    doctorTab: "Doctor",
    hospitalTab: "Hospital",
    doctorDesc: "Individual physicians, specialists & consultants",
    hospitalDesc: "Hospitals, clinics, trauma & diagnostic centres",
    continueGoogle: "Continue with Google",
    signUpGoogle: "Sign up with Google",
    orUseEmail: "or continue with email",
    signInTab: "Sign in",
    createAccountTab: "Create account",
    emailOrUser: "Email or username",
    emailLabel: "Work email",
    passwordLabel: "Password",
    confirmPassword: "Confirm password",
    fullName: "Full name (Dr.)",
    hospitalName: "Hospital / Facility name",
    specialization: "Specialization",
    facilityType: "Facility type",
    licenseNumber: "Medical registration no.",
    regNumber: "Hospital / NABH reg. no.",
    phone: "Phone number",
    emergencyPhone: "24×7 Emergency phone",
    city: "City",
    state: "State / UT",
    signInSubmit: "Sign in",
    signUpSubmit: "Create account",
    advancedKeyToggle: "Sign in with verified identity key",
    identityKeyLabel: "Identity verification token",
    verifySignIn: "Verify and sign in",
    travelerOffline: "Open offline Traveler Aid",
    securityNote: "Encrypted session · Zero tracking · Available in 22 Indian languages",
    passwordMismatch: "Passwords do not match.",
    verifying: "Signing in…",
    creatingAccount: "Creating account…",
  },
  overview: {
    eyebrow: "Care workspace",
    title: "MediCard Overview",
    subtitle: "Unified access for doctors, hospitals, multilingual traveler care, and scheduling.",
    bannerTitle: "Offline Traveler Kit ready",
    bannerBody: "Emergency numbers, medical phrases in 22 Indian languages, and your offline emergency card remain available without internet.",
    scheduling: "Scheduling",
    careWorkflows: "Care workflows",
    aiAssistant: "AI assistant",
    navEyebrow: "Navigation",
    navTitle: "Open workspace module",
    openScheduling: "Open scheduling",
    openClinical: "Open clinical records",
    openProfile: "Edit profile",
    launchAssistant: "Launch assistant",
    recentWorkflows: "Recent workflows",
    pinnedItems: "Pinned items",
  },
  profile: {
    eyebrow: "Account & credentials",
    title: "My Profile",
    subtitle: "Manage your doctor or hospital details, emergency contacts, languages spoken, and workspace preferences.",
    accountDetails: "Account identity",
    professionalDetails: "Doctor credentials",
    facilityDetails: "Hospital & facility details",
    contactLocation: "Contact & location",
    preferences: "Language & preferences",
    saveBtn: "Save profile",
    savingBtn: "Saving…",
    savedMsg: "Profile saved successfully.",
    completion: "Profile completeness",
    fullName: "Full name",
    accountType: "Account type",
    specialization: "Primary specialization",
    licenseNumber: "Medical council registration no.",
    regNumber: "Hospital / NABH registration no.",
    department: "Primary department",
    experienceYears: "Years of experience",
    consultationFee: "Consultation fee (INR)",
    shiftHours: "OPD / Duty hours",
    facilityName: "Hospital / Clinic name",
    facilityType: "Facility type",
    bedCount: "Total beds",
    icuBeds: "ICU beds",
    departments: "Available departments",
    insuranceAccepted: "Cashless insurance / TPA (comma separated)",
    languagesSpoken: "Languages spoken",
    phone: "Primary phone",
    emergencyPhone: "24×7 Emergency phone",
    address: "Street address",
    city: "City",
    state: "State / Union Territory",
    postalCode: "PIN / Postal code",
    country: "Country",
    website: "Website (https://)",
    bio: "Short bio / Facility overview",
    defaultLanguage: "Default interface language",
    syncNote: "Changes apply immediately across your MediCard workspace.",
  },
  travel: {
    eyebrow: "Emergency & multilingual guide",
    title: "Traveler Aid",
    subtitle: "Local emergency numbers, medical phrasebook in all 22 Indian languages, and an offline emergency card.",
    findClinics: "Find nearby clinics",
    destCountry: "Destination country",
    appLanguage: "App language",
    localTime: "Destination time",
    deviceTime: "Device time",
    ambulance: "Ambulance",
    police: "Police",
    fire: "Fire",
    helpline: "Medical helpline",
    currency: "Currency",
    phrasebookTitle: "Medical phrasebook",
    phrasebookSub: "Tap Show for full-screen emergency display to local clinicians.",
    allCategories: "All",
    copy: "Copy",
    copied: "Copied",
    show: "Show",
    cardTitle: "Offline emergency medical card",
    cardSub: "Stored privately on this device for zero-signal emergencies.",
    saveDevice: "Save on device",
    savedOffline: "Saved offline",
    copySummary: "Copy summary",
    clear: "Clear",
    done: "Done",
    fullName: "Full name",
    bloodType: "Blood group",
    homeCountry: "Home country",
    passportLast4: "Passport last 4",
    allergies: "Allergies",
    medications: "Daily medications",
    emergencyName: "Emergency contact name",
    emergencyPhone: "Emergency contact phone",
    insurerName: "Insurer name",
    policyNumber: "Policy number",
    insurerPhone: "24×7 insurer phone",
    guidanceSuffix: "Emergency guidance",
  },
};

type PartialTranslations = {
  [K in keyof UiTranslations]?: Partial<UiTranslations[K]>;
};

function build(overrides: PartialTranslations): UiTranslations {
  return {
    nav: { ...EN.nav, ...overrides.nav },
    status: { ...EN.status, ...overrides.status },
    auth: { ...EN.auth, ...overrides.auth },
    overview: { ...EN.overview, ...overrides.overview },
    profile: { ...EN.profile, ...overrides.profile },
    travel: { ...EN.travel, ...overrides.travel },
  };
}

export const TRANSLATIONS: Record<AppLanguage, UiTranslations> = {
  en: EN,
  hi: build({
    nav: {
      overview: "सारांश",
      profile: "प्रोफ़ाइल",
      travelAid: "यात्री सहायता",
      scheduling: "शेड्यूलिंग",
      careNetwork: "अस्पताल नेटवर्क",
      clinical: "क्लिनिकल व पहचान",
      dataSearch: "डेटा व खोज",
      workspace: "वर्कस्पेस",
      aiAssistant: "AI सहायक",
      signOut: "साइन आउट",
      workspaceLabel: "केयर वर्कस्पेस",
    },
    status: {
      online: "ऑनलाइन",
      offline: "ऑफ़लाइन मोड",
      checking: "जाँच जारी",
      doctorPortal: "डॉक्टर",
      hospitalPortal: "अस्पताल",
      language: "भाषा",
    },
    auth: {
      welcome: "MediCard में आपका स्वागत है",
      signInTitle: "MediCard में साइन इन करें",
      signUpTitle: "MediCard खाता बनाएँ",
      signInSubtitle: "अपने वर्कस्पेस के लिए डॉक्टर या अस्पताल चुनें।",
      signUpSubtitle: "अपना क्लिनिकल या अस्पताल खाता तुरंत पंजीकृत करें।",
      doctorTab: "डॉक्टर",
      hospitalTab: "अस्पताल",
      doctorDesc: "व्यक्तिगत चिकित्सक, विशेषज्ञ और सलाहकार",
      hospitalDesc: "अस्पताल, क्लिनिक, ट्रॉमा और डायग्नोस्टिक केंद्र",
      continueGoogle: "Google से जारी रखें",
      signUpGoogle: "Google से साइन अप करें",
      orUseEmail: "या ईमेल से जारी रखें",
      signInTab: "साइन इन",
      createAccountTab: "खाता बनाएँ",
      emailOrUser: "ईमेल या यूज़रनेम",
      emailLabel: "कार्य ईमेल",
      passwordLabel: "पासवर्ड",
      confirmPassword: "पासवर्ड की पुष्टि करें",
      fullName: "पूरा नाम (डॉ.)",
      hospitalName: "अस्पताल / संस्थान का नाम",
      specialization: "विशेषज्ञता",
      facilityType: "सुविधा का प्रकार",
      licenseNumber: "मेडिकल पंजीकरण संख्या",
      regNumber: "अस्पताल / NABH पंजीकरण सं.",
      phone: "फ़ोन नंबर",
      emergencyPhone: "24×7 आपातकालीन फ़ोन",
      city: "शहर",
      state: "राज्य / केंद्र शासित प्रदेश",
      signInSubmit: "साइन इन करें",
      signUpSubmit: "खाता बनाएँ",
      advancedKeyToggle: "सत्यापित पहचान कुंजी से साइन इन करें",
      travelerOffline: "ऑफ़लाइन यात्री सहायता खोलें",
      securityNote: "एन्क्रिप्टेड सत्र · 22 भारतीय भाषाओं में उपलब्ध",
      passwordMismatch: "पासवर्ड मेल नहीं खाते।",
      verifying: "साइन इन हो रहा है…",
      creatingAccount: "खाता बन रहा है…",
    },
    overview: {
      eyebrow: "केयर वर्कस्पेस",
      title: "MediCard सारांश",
      subtitle: "डॉक्टरों, अस्पतालों, बहुभाषी यात्री सेवा और शेड्यूलिंग के लिए एकीकृत मंच।",
      bannerTitle: "ऑफ़लाइन यात्री किट तैयार है",
      bannerBody: "आपातकालीन नंबर, 22 भारतीय भाषाओं के चिकित्सा वाक्य और आपका आपातकालीन कार्ड बिना इंटरनेट के उपलब्ध हैं।",
      openScheduling: "शेड्यूलिंग खोलें",
      openClinical: "क्लिनिकल रिकॉर्ड खोलें",
      openProfile: "प्रोफ़ाइल संपादित करें",
      launchAssistant: "सहायक शुरू करें",
    },
    profile: {
      eyebrow: "खाता और विवरण",
      title: "मेरी प्रोफ़ाइल",
      subtitle: "अपना डॉक्टर या अस्पताल विवरण, आपातकालीन संपर्क, बोली जाने वाली भाषाएँ और प्राथमिकताएँ प्रबंधित करें।",
      saveBtn: "प्रोफ़ाइल सहेजें",
      savingBtn: "सहेजा जा रहा है…",
      savedMsg: "प्रोफ़ाइल सफलतापूर्वक सहेजी गई।",
      completion: "प्रोफ़ाइल पूर्णता",
      defaultLanguage: "डिफ़ॉल्ट भाषा",
    },
    travel: {
      eyebrow: "आपातकालीन और बहुभाषी मार्गदर्शिका",
      title: "यात्री सहायता",
      subtitle: "स्थानीय आपातकालीन नंबर, 22 भारतीय भाषाओं में चिकित्सा वाक्यांश और ऑफ़लाइन आपातकालीन कार्ड।",
      findClinics: "नज़दीकी अस्पताल खोजें",
      ambulance: "एम्बुलेंस",
      police: "पुलिस",
      fire: "अग्निशमन",
      helpline: "मेडिकल हेल्पलाइन",
      phrasebookTitle: "चिकित्सा वाक्यांश पुस्तिका",
      cardTitle: "ऑफ़लाइन आपातकालीन मेडिकल कार्ड",
      saveDevice: "डिवाइस पर सहेजें",
      savedOffline: "ऑफ़लाइन सहेजा गया",
      copy: "कॉपी",
      copied: "कॉपी किया गया",
      show: "दिखाएँ",
    },
  }),
  bn: build({
    nav: {
      overview: "সংক্ষিপ্ত বিবরণ",
      profile: "প্রোফাইল",
      travelAid: "ভ্রমণ সহায়তা",
      scheduling: "সময়সূচী",
      careNetwork: "হাসপাতাল নেটওয়ার্ক",
      clinical: "ক্লিনিক্যাল ও পরিচয়",
      dataSearch: "ডেটা ও অনুসন্ধান",
      workspace: "ওয়ার্কস্পেস",
      aiAssistant: "AI সহকারী",
      signOut: "সাইন আউট",
    },
    status: { online: "অনলাইন", offline: "অফলাইন মোড", doctorPortal: "ডাক্তার", hospitalPortal: "হাসপাতাল", language: "ভাষা" },
    auth: {
      welcome: "MediCard-এ স্বাগতম",
      signInTitle: "MediCard-এ সাইন ইন করুন",
      signUpTitle: "নতুন অ্যাকাউন্ট তৈরি করুন",
      doctorTab: "ডাক্তার",
      hospitalTab: "হাসপাতাল",
      signInTab: "সাইন ইন",
      createAccountTab: "অ্যাকাউন্ট তৈরি",
      continueGoogle: "Google দিয়ে চালিয়ে যান",
      travelerOffline: "অফলাইন ভ্রমণ সহায়তা খুলুন",
      signInSubmit: "সাইন ইন",
      signUpSubmit: "অ্যাকাউন্ট তৈরি করুন",
    },
    profile: { title: "আমার প্রোফাইল", saveBtn: "প্রোফাইল সংরক্ষণ করুন", savedMsg: "প্রোফাইল সংরক্ষিত হয়েছে।" },
    travel: { title: "ভ্রমণ সহায়তা", ambulance: "অ্যাম্বুলেন্স", police: "পুলিশ", fire: "দমকল", findClinics: "কাছের হাসপাতাল খুঁজুন" },
  }),
  te: build({
    nav: {
      overview: "అవలోకనం",
      profile: "ప్రొఫైల్",
      travelAid: "ప్రయాణ సహాయం",
      scheduling: "షెడ్యూలింగ్",
      careNetwork: "ఆసుపత్రి నెట్‌వర్క్",
      clinical: "క్లినికల్ & గుర్తింపు",
      dataSearch: "డేటా & శోధన",
      workspace: "వర్క్‌స్పేస్",
      aiAssistant: "AI సహాయకుడు",
      signOut: "సైన్ అవుట్",
    },
    status: { online: "ఆన్‌లైన్", offline: "ఆఫ్‌లైన్ మోడ్", doctorPortal: "డాక్టర్", hospitalPortal: "ఆసుపత్రి", language: "భాష" },
    auth: {
      welcome: "MediCard కు స్వాగతం",
      signInTitle: "MediCard లో సైన్ ఇన్ చేయండి",
      signUpTitle: "ఖాతా సృష్టించండి",
      doctorTab: "డాక్టర్",
      hospitalTab: "ఆసుపత్రి",
      signInTab: "సైన్ ఇన్",
      createAccountTab: "ఖాతా సృష్టించు",
      continueGoogle: "Google తో కొనసాగండి",
      travelerOffline: "ఆఫ్‌లైన్ ప్రయాణ సహాయం తెరవండి",
    },
    profile: { title: "నా ప్రొఫైల్", saveBtn: "ప్రొఫైల్ సేవ్ చేయండి", savedMsg: "ప్రొఫైల్ సేవ్ చేయబడింది." },
    travel: { title: "ప్రయాణ సహాయం", ambulance: "అంబులెన్స్", police: "పోలీస్", fire: "అగ్నిమాపక" },
  }),
  mr: build({
    nav: {
      overview: "आढावा",
      profile: "प्रोफाइल",
      travelAid: "प्रवासी मदत",
      scheduling: "वेळापत्रक",
      careNetwork: "रुग्णालय नेटवर्क",
      clinical: "क्लिनिकल व ओळख",
      dataSearch: "डेटा व शोध",
      workspace: "वर्कस्पेस",
      aiAssistant: "AI सहाय्यक",
      signOut: "साइन आउट",
    },
    status: { online: "ऑनलाइन", offline: "ऑफलाइन मोड", doctorPortal: "डॉक्टर", hospitalPortal: "रुग्णालय", language: "भाषा" },
    auth: {
      welcome: "MediCard मध्ये स्वागत आहे",
      signInTitle: "MediCard मध्ये साइन इन करा",
      signUpTitle: "MediCard खाते तयार करा",
      doctorTab: "डॉक्टर",
      hospitalTab: "रुग्णालय",
      signInTab: "साइन इन",
      createAccountTab: "खाते तयार करा",
      continueGoogle: "Google ने पुढे जा",
      travelerOffline: "ऑफलाइन प्रवासी मदत उघडा",
    },
    profile: { title: "माझे प्रोफाइल", saveBtn: "प्रोफाइल जतन करा", savedMsg: "प्रोफाइल यशस्वीरित्या जतन झाले." },
    travel: { title: "प्रवासी मदत", ambulance: "रुग्णवाहिका", police: "पोलीस", fire: "अग्निशमन" },
  }),
  ta: build({
    nav: {
      overview: "கண்ணோட்டம்",
      profile: "சுயவிவரம்",
      travelAid: "பயண உதவி",
      scheduling: "அட்டவணை",
      careNetwork: "மருத்துவமனை வலையமைப்பு",
      clinical: "மருத்துவம் & அடையாளம்",
      dataSearch: "தரவு & தேடல்",
      workspace: "பணியிடம்",
      aiAssistant: "AI உதவியாளர்",
      signOut: "வெளியேறு",
    },
    status: { online: "ஆன்லைன்", offline: "ஆஃப்லைன்", doctorPortal: "மருத்துவர்", hospitalPortal: "மருத்துவமனை", language: "மொழி" },
    auth: {
      welcome: "MediCard-க்கு வரவேற்கிறோம்",
      signInTitle: "MediCard-இல் உள்நுழையவும்",
      signUpTitle: "கணக்கை உருவாக்கவும்",
      doctorTab: "மருத்துவர்",
      hospitalTab: "மருத்துவமனை",
      signInTab: "உள்நுழைக",
      createAccountTab: "கணக்கு உருவாக்கு",
      continueGoogle: "Google மூலம் தொடரவும்",
      travelerOffline: "ஆஃப்லைன் பயண உதவியைத் திறக்கவும்",
    },
    profile: { title: "என் சுயவிவரம்", saveBtn: "சுயவிவரத்தைச் சேமிக்கவும்", savedMsg: "சுயவிவரம் சேமிக்கப்பட்டது." },
    travel: { title: "பயண உதவி", ambulance: "ஆம்புலன்ஸ்", police: "காவல்துறை", fire: "தீயணைப்பு" },
  }),
  ur: build({
    nav: {
      overview: "جائزہ",
      profile: "پروفائل",
      travelAid: "مسافر مدد",
      scheduling: "شیڈولنگ",
      careNetwork: "ہسپتال نیٹ ورک",
      clinical: "کلینیکل اور شناخت",
      dataSearch: "ڈیٹا اور تلاش",
      workspace: "ورک اسپیس",
      aiAssistant: "AI معاون",
      signOut: "سائن آؤٹ",
    },
    status: { online: "آن لائن", offline: "آف لائن موڈ", doctorPortal: "ڈاکٹر", hospitalPortal: "ہسپتال", language: "زبان" },
    auth: {
      welcome: "MediCard میں خوش آمدید",
      signInTitle: "MediCard میں سائن ان کریں",
      signUpTitle: "اکاؤنٹ بنائیں",
      doctorTab: "ڈاکٹر",
      hospitalTab: "ہسپتال",
      signInTab: "سائن ان",
      createAccountTab: "اکاؤنٹ بنائیں",
      continueGoogle: "Google کے ساتھ جاری رکھیں",
      travelerOffline: "آف لائن مسافر مدد کھولیں",
    },
    profile: { title: "میری پروفائل", saveBtn: "پروفائل محفوظ کریں", savedMsg: "پروفائل محفوظ ہو گئی۔" },
    travel: { title: "مسافر مدد", ambulance: "ایمبولینس", police: "پولیس", fire: "فائر بریگیڈ" },
  }),
  gu: build({
    nav: {
      overview: "સારાંશ",
      profile: "પ્રોફાઇલ",
      travelAid: "પ્રવાસી સહાય",
      scheduling: "શિડ્યુલિંગ",
      careNetwork: "હોસ્પિટલ નેટવર્ક",
      clinical: "ક્લિનિકલ અને ઓળખ",
      dataSearch: "ડેટા અને શોધ",
      workspace: "વર્કસ્પેસ",
      aiAssistant: "AI સહાયક",
      signOut: "સાઇન આઉટ",
    },
    status: { online: "ઓનલાઈન", offline: "ઓફલાઈન મોડ", doctorPortal: "ડૉક્ટર", hospitalPortal: "હોસ્પિટલ", language: "ભાષા" },
    auth: {
      welcome: "MediCard માં આપનું સ્વાગત છે",
      signInTitle: "MediCard માં સાઇન ઇન કરો",
      signUpTitle: "નવું ખાતું બનાવો",
      doctorTab: "ડૉક્ટર",
      hospitalTab: "હોસ્પિટલ",
      signInTab: "સાઇન ઇન",
      createAccountTab: "ખાતું બનાવો",
      continueGoogle: "Google સાથે ચાલુ રાખો",
    },
    profile: { title: "મારી પ્રોફાઇલ", saveBtn: "પ્રોફાઇલ સાચવો", savedMsg: "પ્રોફાઇલ સાચવવામાં આવી." },
    travel: { title: "પ્રવાસી સહાય", ambulance: "એમ્બ્યુલન્સ", police: "પોલીસ", fire: "ફાયર" },
  }),
  kn: build({
    nav: {
      overview: "ಅವಲೋಕನ",
      profile: "ಪ್ರೊಫೈಲ್",
      travelAid: "ಪ್ರಯಾಣ ಸಹಾಯ",
      scheduling: "ವೇಳಾಪಟ್ಟಿ",
      careNetwork: "ಆಸ್ಪತ್ರೆ ಜಾಲ",
      clinical: "ಕ್ಲಿನಿಕಲ್ & ಗುರುತು",
      dataSearch: "ಡೇಟಾ & ಹುಡುಕಾಟ",
      workspace: "ವರ್ಕ್‌ಸ್ಪೇಸ್",
      aiAssistant: "AI ಸಹಾಯಕ",
      signOut: "ಸೈನ್ ಔಟ್",
    },
    status: { online: "ಆನ್‌ಲೈನ್", offline: "ಆಫ್‌ಲೈನ್", doctorPortal: "ವೈದ್ಯರು", hospitalPortal: "ಆಸ್ಪತ್ರೆ", language: "ಭಾಷೆ" },
    auth: {
      welcome: "MediCard ಗೆ ಸುಸ್ವಾಗತ",
      signInTitle: "MediCard ಗೆ ಸೈನ್ ಇನ್ ಮಾಡಿ",
      signUpTitle: "ಖಾತೆ ರಚಿಸಿ",
      doctorTab: "ವೈದ್ಯರು",
      hospitalTab: "ಆಸ್ಪತ್ರೆ",
      continueGoogle: "Google ಮೂಲಕ ಮುಂದುವರಿಯಿರಿ",
    },
    profile: { title: "ನನ್ನ ಪ್ರೊಫೈಲ್", saveBtn: "ಪ್ರೊಫೈಲ್ ಉಳಿಸಿ" },
    travel: { title: "ಪ್ರಯಾಣ ಸಹಾಯ", ambulance: "ಆಂಬ್ಯುಲೆನ್ಸ್", police: "ಪೊಲೀಸ್", fire: "ಅಗ್ನಿಶಾಮಕ" },
  }),
  ml: build({
    nav: {
      overview: "അവലോകനം",
      profile: "പ്രൊഫൈൽ",
      travelAid: "യാത്രാ സഹായം",
      scheduling: "ഷെഡ്യൂളിംഗ്",
      careNetwork: "ആശുപത്രി ശൃംഖല",
      clinical: "ക്ലിനിക്കൽ & തിരിച്ചറിയൽ",
      dataSearch: "ഡാറ്റ & തിരയൽ",
      workspace: "വർക്ക്‌സ്‌പേസ്",
      aiAssistant: "AI സഹായി",
      signOut: "സൈൻ ഔട്ട്",
    },
    status: { online: "ഓൺലൈൻ", offline: "ഓഫ്‌ലൈൻ", doctorPortal: "ഡോക്ടർ", hospitalPortal: "ആശുപത്രി", language: "ഭാഷ" },
    auth: {
      welcome: "MediCard-ലേക്ക് സ്വാഗതം",
      signInTitle: "MediCard-ൽ സൈൻ ഇൻ ചെയ്യുക",
      signUpTitle: "അക്കൗണ്ട് സൃഷ്ടിക്കുക",
      doctorTab: "ഡോക്ടർ",
      hospitalTab: "ആശുപത്രി",
      continueGoogle: "Google ഉപയോഗിച്ച് തുടരുക",
    },
    profile: { title: "എന്റെ പ്രൊഫൈൽ", saveBtn: "പ്രൊഫൈൽ സേവ് ചെയ്യുക" },
    travel: { title: "യാത്രാ സഹായം", ambulance: "ആംബുലൻസ്", police: "പോലീസ്", fire: "ഫയർ" },
  }),
  or: build({
    nav: {
      overview: "ସାରାଂଶ",
      profile: "ପ୍ରୋଫାଇଲ୍",
      travelAid: "ଯାତ୍ରୀ ସହାୟତା",
      scheduling: "ସମୟସୂଚୀ",
      careNetwork: "ଡାକ୍ତରଖାନା ନେଟୱର୍କ",
      clinical: "କ୍ଲିନିକାଲ୍ ଓ ପରିଚୟ",
      dataSearch: "ଡାଟା ଓ ସନ୍ଧାନ",
      workspace: "ୱାର୍କସ୍ପେସ୍",
      aiAssistant: "AI ସହାୟକ",
      signOut: "ସାଇନ୍ ଆଉଟ୍",
    },
    status: { online: "ଅନଲାଇନ୍", offline: "ଅଫଲାଇନ୍", doctorPortal: "ଡାକ୍ତର", hospitalPortal: "ଡାକ୍ତରଖାନା", language: "ଭାଷା" },
    auth: { welcome: "MediCard କୁ ସ୍ୱାଗତ", doctorTab: "ଡାକ୍ତର", hospitalTab: "ଡାକ୍ତରଖାନା" },
    profile: { title: "ମୋ ପ୍ରୋଫାଇଲ୍", saveBtn: "ସେଭ୍ କରନ୍ତୁ" },
    travel: { title: "ଯାତ୍ରୀ ସହାୟତା", ambulance: "ଆମ୍ବୁଲାନ୍ସ", police: "ପୋଲିସ୍", fire: "ଅଗ୍ନିଶମ" },
  }),
  pa: build({
    nav: {
      overview: "ਸਾਰ",
      profile: "ਪ੍ਰੋਫ਼ਾਈਲ",
      travelAid: "ਯਾਤਰੀ ਸਹਾਇਤਾ",
      scheduling: "ਸ਼ਡਿਊਲਿੰਗ",
      careNetwork: "ਹਸਪਤਾਲ ਨੈੱਟਵਰਕ",
      clinical: "ਕਲੀਨੀਕਲ ਤੇ ਪਛਾਣ",
      dataSearch: "ਡੇਟਾ ਤੇ ਖੋਜ",
      workspace: "ਵਰਕਸਪੇਸ",
      aiAssistant: "AI ਸਹਾਇਕ",
      signOut: "ਸਾਈਨ ਆਊਟ",
    },
    status: { online: "ਔਨਲਾਈਨ", offline: "ਔਫ਼ਲਾਈਨ", doctorPortal: "ਡਾਕਟਰ", hospitalPortal: "ਹਸਪਤਾਲ", language: "ਭਾਸ਼ਾ" },
    auth: { welcome: "MediCard ਵਿੱਚ ਜੀ ਆਇਆਂ ਨੂੰ", doctorTab: "ਡਾਕਟਰ", hospitalTab: "ਹਸਪਤਾਲ" },
    profile: { title: "ਮੇਰੀ ਪ੍ਰੋਫ਼ਾਈਲ", saveBtn: "ਪ੍ਰੋਫ਼ਾਈਲ ਸੰਭਾਲੋ" },
    travel: { title: "ਯਾਤਰੀ ਸਹਾਇਤਾ", ambulance: "ਐਂਬੂਲੈਂਸ", police: "ਪੁਲਿਸ", fire: "ਫ਼ਾਇਰ" },
  }),
  as: build({
    nav: {
      overview: "সাৰাংশ",
      profile: "প্ৰ'ফাইল",
      travelAid: "যাত্ৰী সহায়",
      scheduling: "সময়সূচী",
      careNetwork: "চিকিৎসালয় নেটৱৰ্ক",
      clinical: "ক্লিনিকেল আৰু পৰিচয়",
      dataSearch: "ডেটা আৰু সন্ধান",
      workspace: "ৱৰ্কস্পেচ",
      aiAssistant: "AI সহায়ক",
      signOut: "ছাইন আউট",
    },
    status: { online: "অনলাইন", offline: "অফলাইন", doctorPortal: "চিকিৎসক", hospitalPortal: "চিকিৎসালয়", language: "ভাষা" },
    auth: { welcome: "MediCard লৈ স্বাগতম", doctorTab: "চিকিৎসক", hospitalTab: "চিকিৎসালয়" },
    profile: { title: "মোৰ প্ৰ'ফাইল", saveBtn: "সংৰক্ষণ কৰক" },
    travel: { title: "যাত্ৰী সহায়", ambulance: "এম্বুলেন্স", police: "আৰক্ষী", fire: "অগ্নিনিৰ্বাপক" },
  }),
  mai: build({
    nav: {
      overview: "सारांश",
      profile: "प्रोफाइल",
      travelAid: "यात्री सहायता",
      scheduling: "समय-सारिणी",
      careNetwork: "अस्पताल नेटवर्क",
      clinical: "क्लिनिकल आ पहचान",
      dataSearch: "डेटा आ खोज",
      workspace: "वर्कस्पेस",
      aiAssistant: "AI सहायक",
      signOut: "साइन आउट",
    },
    status: { doctorPortal: "डॉक्टर", hospitalPortal: "अस्पताल", language: "भाषा" },
    auth: { welcome: "MediCard मे स्वागत अछि", doctorTab: "डॉक्टर", hospitalTab: "अस्पताल" },
    profile: { title: "हमर प्रोफाइल", saveBtn: "सहेजू" },
    travel: { title: "यात्री सहायता", ambulance: "एम्बुलेंस", police: "पुलिस", fire: "दमकल" },
  }),
  sat: build({
    nav: {
      overview: "ᱥᱟᱨᱟᱝᱥ",
      profile: "ᱯᱨᱚᱯᱷᱟᱭᱤᱞ",
      travelAid: "ᱫᱟᱬᱟᱱ ᱜᱚᱲᱚ",
      scheduling: "ᱚᱠᱛᱚ ᱛᱟᱞᱤᱠᱟ",
      careNetwork: "ᱦᱟᱥᱯᱟᱛᱟᱞ ᱱᱮᱴᱣᱟᱨᱠ",
      clinical: "ᱠᱞᱤᱱᱤᱠᱟᱞ ᱟᱨ ᱩᱯᱨᱩᱢ",
      dataSearch: "ᱰᱟᱴᱟ ᱟᱨ ᱥᱮᱸᱫᱽᱨᱟ",
      workspace: "ᱣᱟᱨᱠᱥᱯᱮᱥ",
      aiAssistant: "AI ᱜᱚᱲᱚᱭᱤᱡ",
      signOut: "ᱥᱟᱭᱤᱱ ᱟᱣᱩᱴ",
    },
    status: { doctorPortal: "ᱰᱟᱠᱛᱚᱨ", hospitalPortal: "ᱦᱟᱥᱯᱟᱛᱟᱞ", language: "ᱯᱟᱹᱨᱥᱤ" },
    auth: { welcome: "MediCard ᱨᱮ ᱥᱟᱹᱜᱩᱱ ᱫᱟᱨᱟᱢ", doctorTab: "ᱰᱟᱠᱛᱚᱨ", hospitalTab: "ᱦᱟᱥᱯᱟᱛᱟᱞ" },
    profile: { title: "ᱤᱧᱟᱜ ᱯᱨᱚᱯᱷᱟᱭᱤᱞ", saveBtn: "ᱥᱟᱸᱪᱟᱣ" },
    travel: { title: "ᱫᱟᱬᱟᱱ ᱜᱚᱲᱚ", ambulance: "ᱮᱢᱵᱩᱞᱮᱱᱥ", police: "ᱯᱩᱞᱤᱥ", fire: "ᱥᱮᱸᱜᱮᱞ ᱤᱬᱤᱡ" },
  }),
  ks: build({
    nav: {
      overview: "خُلاصہ",
      profile: "پروفائل",
      travelAid: "سفری مدد",
      scheduling: "شیڈولنگ",
      careNetwork: "ہسپتال نیٹ ورک",
      clinical: "کلینیکل تہٕ شناخت",
      dataSearch: "ڈیٹا تہٕ تلاش",
      workspace: "ورک سپیس",
      aiAssistant: "AI مددگار",
      signOut: "سائن آؤٹ",
    },
    status: { doctorPortal: "ڈاکٹر", hospitalPortal: "ہسپتال", language: "زبان" },
    auth: { welcome: "MediCard مَنٛز خوش آمدید", doctorTab: "ڈاکٹر", hospitalTab: "ہسپتال" },
    profile: { title: "میٲنؠ پروفائل", saveBtn: "محفوظ کٔرِو" },
    travel: { title: "سفری مدد", ambulance: "ایمبولینس", police: "پولیس", fire: "فائر" },
  }),
  ne: build({
    nav: {
      overview: "सारांश",
      profile: "प्रोफाइल",
      travelAid: "यात्री सहायता",
      scheduling: "समय तालिका",
      careNetwork: "अस्पताल सञ्जाल",
      clinical: "क्लिनिकल र पहिचान",
      dataSearch: "डेटा र खोज",
      workspace: "वर्कस्पेस",
      aiAssistant: "AI सहायक",
      signOut: "साइन आउट",
    },
    status: { doctorPortal: "डाक्टर", hospitalPortal: "अस्पताल", language: "भाषा" },
    auth: { welcome: "MediCard मा स्वागत छ", doctorTab: "डाक्टर", hospitalTab: "अस्पताल" },
    profile: { title: "मेरो प्रोफाइल", saveBtn: "सेभ गर्नुहोस्" },
    travel: { title: "यात्री सहायता", ambulance: "एम्बुलेन्स", police: "प्रहरी", fire: "दमकल" },
  }),
  kok: build({
    nav: {
      overview: "सारांश",
      profile: "प्रोफायल",
      travelAid: "प्रवासी मदत",
      scheduling: "वेळापत्रक",
      careNetwork: "हॉस्पिटल नेटवर्क",
      clinical: "क्लिनिकल आनी वळख",
      dataSearch: "डेटा आनी सोद",
      workspace: "वर्कस्पेस",
      aiAssistant: "AI मजतगार",
      signOut: "साइन आउट",
    },
    status: { doctorPortal: "डॉक्टर", hospitalPortal: "हॉस्पिटल", language: "भास" },
    auth: { welcome: "MediCard मदीं येवकार", doctorTab: "डॉक्टर", hospitalTab: "हॉस्पिटल" },
    profile: { title: "म्हजें प्रोफायल", saveBtn: "जतन करात" },
    travel: { title: "प्रवासी मदत", ambulance: "अ‍ॅम्ब्युलन्स", police: "पुलीस", fire: "उजो पालोवपी" },
  }),
  sd: build({
    nav: {
      overview: "خلاصو",
      profile: "پروفائيل",
      travelAid: "مسافر مدد",
      scheduling: "شيڊولنگ",
      careNetwork: "اسپتال نيٽ ورڪ",
      clinical: "ڪلينڪل ۽ سڃاڻپ",
      dataSearch: "ڊيٽا ۽ ڳولا",
      workspace: "ورڪ اسپيس",
      aiAssistant: "AI مددگار",
      signOut: "سائن آئوٽ",
    },
    status: { doctorPortal: "ڊاڪٽر", hospitalPortal: "اسپتال", language: "ٻولي" },
    auth: { welcome: "MediCard ۾ ڀليڪار", doctorTab: "ڊاڪٽر", hospitalTab: "اسپتال" },
    profile: { title: "منهنجي پروفائيل", saveBtn: "محفوظ ڪريو" },
    travel: { title: "مسافر مدد", ambulance: "ايمبولينس", police: "پوليس", fire: "فائر" },
  }),
  doi: build({
    nav: {
      overview: "सारांश",
      profile: "प्रोफाइल",
      travelAid: "यात्री मदाद",
      scheduling: "समय-सारणी",
      careNetwork: "हस्पताल नेटवर्क",
      clinical: "क्लिनिकल ते पछाण",
      dataSearch: "डेटा ते खोज",
      workspace: "वर्कस्पेस",
      aiAssistant: "AI सहायक",
      signOut: "साइन आउट",
    },
    status: { doctorPortal: "डाक्टर", hospitalPortal: "हस्पताल", language: "भाशा" },
    auth: { welcome: "MediCard च तुंदा स्वागत ऐ", doctorTab: "डाक्टर", hospitalTab: "हस्पताल" },
    profile: { title: "मेरी प्रोफाइल", saveBtn: "संभालो" },
    travel: { title: "यात्री मदाद", ambulance: "एम्बुलेंस", police: "पुलीस", fire: "दमकल" },
  }),
  mni: build({
    nav: {
      overview: "ꯁꯝꯂꯞꯄ",
      profile: "ꯄ꯭ꯔꯣꯐꯥꯏꯜ",
      travelAid: "ꯆꯠꯊꯣꯛ-ꯆꯠꯁꯤꯟ ꯃꯇꯦꯡ",
      scheduling: "ꯃꯇꯝ ꯂꯦꯞꯄ",
      careNetwork: "ꯍꯣꯁꯄꯤꯇꯥꯜ ꯅꯦꯠꯋꯥꯔꯛ",
      clinical: "ꯀ꯭ꯂꯤꯅꯤꯀꯦꯜ ꯑꯃꯁꯨꯡ ꯃꯁꯛ",
      dataSearch: "ꯗꯥꯇꯥ ꯑꯃꯁꯨꯡ ꯊꯤꯕ",
      workspace: "ꯋꯥꯔꯛꯁ꯭ꯄꯦꯁ",
      aiAssistant: "AI ꯃꯇꯦꯡ ꯄꯥꯡꯕ",
      signOut: "ꯁꯥꯏꯟ ꯑꯥꯎꯠ",
    },
    status: { doctorPortal: "ꯗꯣꯛꯇꯔ", hospitalPortal: "ꯍꯣꯁꯄꯤꯇꯥꯜ", language: "ꯂꯣꯟ" },
    auth: { welcome: "MediCard ꯗ ꯇꯔꯥꯝꯅ ꯑꯣꯛꯆꯔꯤ", doctorTab: "ꯗꯣꯛꯇꯔ", hospitalTab: "ꯍꯣꯁꯄꯤꯇꯥꯜ" },
    profile: { title: "ꯑꯩꯒꯤ ꯄ꯭ꯔꯣꯐꯥꯏꯜ", saveBtn: "ꯁꯦꯚ ꯇꯧꯕ" },
    travel: { title: "ꯆꯠꯊꯣꯛ-ꯆꯠꯁꯤꯟ ꯃꯇꯦꯡ", ambulance: "ꯑꯦꯝꯕꯨꯂꯦꯟꯁ", police: "ꯄꯨꯂꯤꯁ", fire: "ꯐꯥꯌꯥꯔ" },
  }),
  brx: build({
    nav: {
      overview: "सुंदय",
      profile: "प्रोफाइल",
      travelAid: "दावबायग्रा हेफाजाब",
      scheduling: "सम फारि",
      careNetwork: "देहाफाहाम नेटवर्क",
      clinical: "क्लिनिकेल आरो सिनायथि",
      dataSearch: "डाटा आरो नायगिरनाय",
      workspace: "वर्कस्पेस",
      aiAssistant: "AI हेफाजाबगिरि",
      signOut: "साइन आउट",
    },
    status: { doctorPortal: "डक्टर", hospitalPortal: "हस्पिटल", language: "राव" },
    auth: { welcome: "MediCard आव बरायबाय", doctorTab: "डक्टर", hospitalTab: "हस्पिटल" },
    profile: { title: "आंनि प्रोफाइल", saveBtn: "दोनथुम" },
    travel: { title: "दावबायग्रा हेफाजाब", ambulance: "एम्बुलेन्स", police: "पुलिस", fire: "अर खोमोरग्रा" },
  }),
  sa: build({
    nav: {
      overview: "सारांशः",
      profile: "परिचयः",
      travelAid: "यात्रिसहाय्यम्",
      scheduling: "समयसारिणी",
      careNetwork: "चिकित्सालयजालम्",
      clinical: "चिकित्सा च परिचयः",
      dataSearch: "दत्तांशः अन्वेषणम्",
      workspace: "कार्यक्षेत्रम्",
      aiAssistant: "AI सहायकः",
      signOut: "निर्गच्छतु",
    },
    status: { doctorPortal: "चिकित्सकः", hospitalPortal: "चिकित्सालयः", language: "भाषा" },
    auth: { welcome: "MediCard मध्ये स्वागतम्", doctorTab: "चिकित्सकः", hospitalTab: "चिकित्सालयः" },
    profile: { title: "मम परिचयः", saveBtn: "रक्षतु" },
    travel: { title: "यात्रिसहाय्यम्", ambulance: "रोगवाहनम्", police: "आरक्षकः", fire: "अग्निशमनम्" },
  }),
  es: build({
    nav: {
      overview: "Resumen",
      profile: "Perfil",
      travelAid: "Ayuda al viajero",
      scheduling: "Agenda",
      careNetwork: "Red médica",
      clinical: "Clínica e identidad",
      dataSearch: "Datos y búsqueda",
      workspace: "Espacio",
      aiAssistant: "Asistente IA",
      signOut: "Cerrar sesión",
    },
    status: { online: "En línea", offline: "Sin conexión", doctorPortal: "Médico", hospitalPortal: "Hospital", language: "Idioma" },
    auth: { welcome: "Bienvenido a MediCard", doctorTab: "Médico", hospitalTab: "Hospital" },
    profile: { title: "Mi perfil", saveBtn: "Guardar perfil" },
    travel: { title: "Ayuda al viajero", ambulance: "Ambulancia", police: "Policía", fire: "Bomberos" },
  }),
  fr: build({
    nav: {
      overview: "Aperçu",
      profile: "Profil",
      travelAid: "Aide voyageur",
      scheduling: "Rendez-vous",
      careNetwork: "Réseau médical",
      clinical: "Clinique & identité",
      dataSearch: "Données & recherche",
      workspace: "Espace",
      aiAssistant: "Assistant IA",
      signOut: "Déconnexion",
    },
    status: { online: "En ligne", offline: "Hors ligne", doctorPortal: "Médecin", hospitalPortal: "Hôpital", language: "Langue" },
    auth: { welcome: "Bienvenue sur MediCard", doctorTab: "Médecin", hospitalTab: "Hôpital" },
    profile: { title: "Mon profil", saveBtn: "Enregistrer" },
    travel: { title: "Aide voyageur", ambulance: "Ambulance", police: "Police", fire: "Pompiers" },
  }),
  de: build({
    nav: {
      overview: "Übersicht",
      profile: "Profil",
      travelAid: "Reisehilfe",
      scheduling: "Termine",
      careNetwork: "Kliniken",
      clinical: "Klinik & Ausweis",
      dataSearch: "Daten & Suche",
      workspace: "Workspace",
      aiAssistant: "KI-Assistent",
      signOut: "Abmelden",
    },
    status: { online: "Online", offline: "Offline", doctorPortal: "Arzt", hospitalPortal: "Krankenhaus", language: "Sprache" },
    auth: { welcome: "Willkommen bei MediCard", doctorTab: "Arzt", hospitalTab: "Krankenhaus" },
    profile: { title: "Mein Profil", saveBtn: "Profil speichern" },
    travel: { title: "Reisehilfe", ambulance: "Notruf", police: "Polizei", fire: "Feuerwehr" },
  }),
  ja: build({
    nav: {
      overview: "概要",
      profile: "プロフィール",
      travelAid: "渡航サポート",
      scheduling: "予約・予定",
      careNetwork: "医療マップ",
      clinical: "記録・認証",
      dataSearch: "データ検索",
      workspace: "ワークスペース",
      aiAssistant: "AIアシスタント",
      signOut: "サインアウト",
    },
    status: { online: "オンライン", offline: "オフライン", doctorPortal: "医師", hospitalPortal: "病院", language: "言語" },
    auth: { welcome: "MediCardへようこそ", doctorTab: "医師", hospitalTab: "病院" },
    profile: { title: "プロフィール", saveBtn: "保存する" },
    travel: { title: "渡航サポート", ambulance: "救急車", police: "警察", fire: "消防" },
  }),
};

export function getTranslations(lang: AppLanguage | string | undefined): UiTranslations {
  if (lang && lang in TRANSLATIONS) {
    return TRANSLATIONS[lang as AppLanguage];
  }
  return EN;
}
