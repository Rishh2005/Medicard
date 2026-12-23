export type IndianLanguage =
  | "hi"
  | "bn"
  | "te"
  | "mr"
  | "ta"
  | "ur"
  | "gu"
  | "kn"
  | "ml"
  | "or"
  | "pa"
  | "as"
  | "mai"
  | "sat"
  | "ks"
  | "ne"
  | "kok"
  | "sd"
  | "doi"
  | "mni"
  | "brx"
  | "sa";

export type IntlLanguage = "es" | "fr" | "de" | "ja";

export type AppLanguage = "en" | IndianLanguage | IntlLanguage;

export interface LanguageMeta {
  code: AppLanguage;
  label: string;
  nativeLabel: string;
  group: "default" | "indian" | "international";
  region?: string;
  rtl?: boolean;
}

export const ENGLISH_LANGUAGE: LanguageMeta = {
  code: "en",
  label: "English",
  nativeLabel: "English",
  group: "default",
  region: "Global / India",
};

/**
 * All 22 Scheduled Languages of India (Eighth Schedule of the Constitution of India).
 */
export const INDIAN_LANGUAGES: LanguageMeta[] = [
  { code: "hi", label: "Hindi", nativeLabel: "हिन्दी", group: "indian", region: "North & Central India" },
  { code: "bn", label: "Bengali", nativeLabel: "বাংলা", group: "indian", region: "West Bengal & Tripura" },
  { code: "te", label: "Telugu", nativeLabel: "తెలుగు", group: "indian", region: "Andhra Pradesh & Telangana" },
  { code: "mr", label: "Marathi", nativeLabel: "मराठी", group: "indian", region: "Maharashtra" },
  { code: "ta", label: "Tamil", nativeLabel: "தமிழ்", group: "indian", region: "Tamil Nadu & Puducherry" },
  { code: "ur", label: "Urdu", nativeLabel: "اردو", group: "indian", region: "Pan-India", rtl: true },
  { code: "gu", label: "Gujarati", nativeLabel: "ગુજરાતી", group: "indian", region: "Gujarat" },
  { code: "kn", label: "Kannada", nativeLabel: "ಕನ್ನಡ", group: "indian", region: "Karnataka" },
  { code: "ml", label: "Malayalam", nativeLabel: "മലയാളം", group: "indian", region: "Kerala & Lakshadweep" },
  { code: "or", label: "Odia", nativeLabel: "ଓଡ଼ିଆ", group: "indian", region: "Odisha" },
  { code: "pa", label: "Punjabi", nativeLabel: "ਪੰਜਾਬੀ", group: "indian", region: "Punjab & Chandigarh" },
  { code: "as", label: "Assamese", nativeLabel: "অসমীয়া", group: "indian", region: "Assam" },
  { code: "mai", label: "Maithili", nativeLabel: "मैथिली", group: "indian", region: "Bihar & Jharkhand" },
  { code: "sat", label: "Santali", nativeLabel: "ᱥᱟᱱᱛᱟᱲᱤ", group: "indian", region: "Jharkhand, Odisha & WB" },
  { code: "ks", label: "Kashmiri", nativeLabel: "کٲشُر", group: "indian", region: "Jammu & Kashmir", rtl: true },
  { code: "ne", label: "Nepali", nativeLabel: "नेपाली", group: "indian", region: "Sikkim & Darjeeling" },
  { code: "kok", label: "Konkani", nativeLabel: "कोंकणी", group: "indian", region: "Goa & Konkan Coast" },
  { code: "sd", label: "Sindhi", nativeLabel: "سنڌي", group: "indian", region: "Gujarat & Maharashtra", rtl: true },
  { code: "doi", label: "Dogri", nativeLabel: "डोगरी", group: "indian", region: "Jammu & Himachal" },
  { code: "mni", label: "Manipuri", nativeLabel: "ꯃꯤꯇꯩꯂꯣꯟ", group: "indian", region: "Manipur" },
  { code: "brx", label: "Bodo", nativeLabel: "बर'", group: "indian", region: "Assam (Bodoland)" },
  { code: "sa", label: "Sanskrit", nativeLabel: "संस्कृतम्", group: "indian", region: "Classical / Pan-India" },
];

export const INTL_LANGUAGES: LanguageMeta[] = [
  { code: "es", label: "Spanish", nativeLabel: "Español", group: "international" },
  { code: "fr", label: "French", nativeLabel: "Français", group: "international" },
  { code: "de", label: "German", nativeLabel: "Deutsch", group: "international" },
  { code: "ja", label: "Japanese", nativeLabel: "日本語", group: "international" },
];

export const ALL_LANGUAGES: LanguageMeta[] = [
  ENGLISH_LANGUAGE,
  ...INDIAN_LANGUAGES,
  ...INTL_LANGUAGES,
];

const LANGUAGE_MAP = new Map<string, LanguageMeta>(
  ALL_LANGUAGES.map((lang) => [lang.code, lang]),
);

export function isValidLanguage(code: string | null | undefined): code is AppLanguage {
  return Boolean(code && LANGUAGE_MAP.has(code));
}

export function getLanguageMeta(code: AppLanguage | string | undefined): LanguageMeta {
  return (code && LANGUAGE_MAP.get(code)) || ENGLISH_LANGUAGE;
}

export function isRtlLanguage(code: AppLanguage | string | undefined): boolean {
  return Boolean(getLanguageMeta(code).rtl);
}

export const INDIAN_STATES_AND_UTS: string[] = [
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chhattisgarh",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
  "Andaman and Nicobar Islands",
  "Chandigarh",
  "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi (NCT)",
  "Jammu and Kashmir",
  "Ladakh",
  "Lakshadweep",
  "Puducherry",
];

export const MEDICAL_SPECIALIZATIONS: string[] = [
  "General Medicine / Internal Medicine",
  "Emergency & Trauma Care",
  "Cardiology",
  "Pediatrics",
  "Obstetrics & Gynecology",
  "Orthopedics",
  "Neurology",
  "General Surgery",
  "Dermatology",
  "ENT (Otolaryngology)",
  "Ophthalmology",
  "Psychiatry",
  "Pulmonology",
  "Oncology",
  "Nephrology",
  "Gastroenterology",
  "Anesthesiology",
  "Radiology",
  "Travel & Infectious Medicine",
  "Ayurveda / AYUSH",
];

export const HOSPITAL_FACILITY_TYPES: string[] = [
  "Multi-Specialty Hospital",
  "Super-Specialty Hospital",
  "General / District Hospital",
  "Primary Health Centre (PHC)",
  "Emergency & Trauma Centre",
  "Nursing Home / Clinic",
  "Diagnostic & Pathology Centre",
  "Medical College Hospital",
  "Telemedicine & Travel Clinic",
];

export const CLINICAL_DEPARTMENTS: string[] = [
  "Emergency / Casualty",
  "ICU & Critical Care",
  "Outpatient (OPD)",
  "Inpatient (IPD)",
  "Cardiology",
  "Pediatrics & NICU",
  "Maternity & OB-GYN",
  "Orthopedics",
  "Neurology",
  "Surgery & OT",
  "Radiology & Imaging",
  "Pathology Lab",
  "Pharmacy (24x7)",
  "International Patient Desk",
];
