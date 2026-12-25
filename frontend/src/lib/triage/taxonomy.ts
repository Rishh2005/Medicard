export const TRIAGE_LABELS = ["self_care", "routine", "urgent", "emergency"] as const;
export type TriageLabel = (typeof TRIAGE_LABELS)[number];

export const LABEL_RANK: Record<TriageLabel, number> = {
  self_care: 0,
  routine: 1,
  urgent: 2,
  emergency: 3,
};

export const LABEL_META: Record<
  TriageLabel,
  { title: string; window: string; guidance: string; tone: "ok" | "info" | "warn" | "danger" }
> = {
  self_care: {
    title: "Self-care",
    window: "Watch at home",
    guidance: "Symptoms look mild. Rest, fluids and symptom relief are usually enough — see a clinician if things change.",
    tone: "ok",
  },
  routine: {
    title: "Routine appointment",
    window: "Within 24–72 hours",
    guidance: "Worth booking a normal appointment or visit. No signs of immediate danger, but it should be looked at.",
    tone: "info",
  },
  urgent: {
    title: "Urgent care",
    window: "Within a few hours",
    guidance: "Needs same-day assessment. Go to an urgent care clinic or contact your doctor today.",
    tone: "warn",
  },
  emergency: {
    title: "Emergency",
    window: "Right now",
    guidance: "Potentially time-critical. Go to the nearest emergency department or call your local emergency number.",
    tone: "danger",
  },
};

/** Care-queue priority values allowed by the care_workflows table. */
export type CarePriority = "routine" | "urgent" | "immediate";

export const PRIORITY_BY_LABEL: Record<TriageLabel, CarePriority> = {
  self_care: "routine",
  routine: "routine",
  urgent: "urgent",
  emergency: "immediate",
};

export type SymptomGroup =
  | "Breathing & chest"
  | "Head & nerves"
  | "Fever, urine & general"
  | "Digestive"
  | "Skin, joints & injury"
  | "Mood & safety";

export interface SymptomDef {
  id: string;
  label: string;
  group: SymptomGroup;
  redFlag?: boolean;
}

export const SYMPTOMS: SymptomDef[] = [
  { id: "chest_pain", label: "Chest pain or pressure", group: "Breathing & chest", redFlag: true },
  { id: "shortness_of_breath", label: "Shortness of breath at rest", group: "Breathing & chest" },
  { id: "wheezing", label: "Wheezing or noisy breathing", group: "Breathing & chest" },
  { id: "cough", label: "Cough", group: "Breathing & chest" },
  { id: "palpitations", label: "Racing or pounding heartbeat", group: "Breathing & chest" },

  { id: "one_sided_weakness", label: "Weakness on one side of the body", group: "Head & nerves", redFlag: true },
  { id: "slurred_speech", label: "Slurred or lost speech", group: "Head & nerves", redFlag: true },
  { id: "confusion", label: "New confusion or drowsiness", group: "Head & nerves", redFlag: true },
  { id: "seizure", label: "Seizure or fit", group: "Head & nerves", redFlag: true },
  { id: "fainting", label: "Fainting or blackout", group: "Head & nerves", redFlag: true },
  { id: "severe_headache", label: "Sudden severe headache", group: "Head & nerves" },
  { id: "headache", label: "Mild headache", group: "Head & nerves" },
  { id: "blurred_vision", label: "New blurred vision", group: "Head & nerves" },
  { id: "dizziness", label: "Dizziness or lightheadedness", group: "Head & nerves" },

  { id: "high_fever", label: "High fever (39°C / 102°F or more)", group: "Fever, urine & general" },
  { id: "mild_fever", label: "Mild fever (below 38.5°C / 101°F)", group: "Fever, urine & general" },
  { id: "sore_throat", label: "Sore throat", group: "Fever, urine & general" },
  { id: "runny_nose", label: "Runny or blocked nose", group: "Fever, urine & general" },
  { id: "urinary_pain", label: "Burning when urinating", group: "Fever, urine & general" },
  { id: "fatigue", label: "Unusual tiredness", group: "Fever, urine & general" },

  { id: "vomiting", label: "Vomiting", group: "Digestive" },
  { id: "nausea", label: "Nausea", group: "Digestive" },
  { id: "diarrhea", label: "Diarrhoea", group: "Digestive" },
  { id: "abdominal_pain", label: "Abdominal pain", group: "Digestive" },
  { id: "severe_abdominal_pain", label: "Severe or worsening abdominal pain", group: "Digestive", redFlag: true },
  { id: "blood_in_stool", label: "Blood in stool or vomit", group: "Digestive", redFlag: true },
  { id: "dehydration", label: "Signs of dehydration (dry mouth, no urine)", group: "Digestive" },

  { id: "severe_bleeding", label: "Heavy or uncontrolled bleeding", group: "Skin, joints & injury", redFlag: true },
  { id: "severe_allergic_reaction", label: "Lip or throat swelling after exposure", group: "Skin, joints & injury", redFlag: true },
  { id: "injury", label: "Injury or suspected fracture", group: "Skin, joints & injury" },
  { id: "burn", label: "Burn", group: "Skin, joints & injury" },
  { id: "rash", label: "New rash", group: "Skin, joints & injury" },
  { id: "joint_pain", label: "Joint or muscle ache", group: "Skin, joints & injury" },
  { id: "back_pain", label: "Back pain", group: "Skin, joints & injury" },

  { id: "suicidal_thoughts", label: "Thoughts of self-harm", group: "Mood & safety", redFlag: true },
];

export const SYMPTOM_BY_ID: Record<string, SymptomDef> = Object.fromEntries(
  SYMPTOMS.map((symptom) => [symptom.id, symptom]),
);

export const SYMPTOM_IDS = SYMPTOMS.map((symptom) => symptom.id);
export const RED_FLAG_IDS = SYMPTOMS.filter((symptom) => symptom.redFlag).map((symptom) => symptom.id);

export const SYMPTOM_GROUPS: SymptomGroup[] = Array.from(new Set(SYMPTOMS.map((symptom) => symptom.group)));

export const MAX_SYMPTOMS = 15;
export const AGE_RANGE = { min: 0, max: 120 };
export const DURATION_RANGE = { min: 0, max: 3650 };
export const SEVERITY_RANGE = { min: 1, max: 10 };

export const NUMERIC_FEATURES = ["age_years", "duration_days", "severity"] as const;
export const FEATURE_NAMES = [...SYMPTOM_IDS.map((id) => `symptom:${id}`), ...NUMERIC_FEATURES];

export interface TriageInput {
  symptoms: string[];
  ageYears: number;
  durationDays: number;
  severity: number;
}

export function isTriageLabel(value: unknown): value is TriageLabel {
  return typeof value === "string" && (TRIAGE_LABELS as readonly string[]).includes(value);
}

export type ParseResult = { ok: true; value: TriageInput } | { ok: false; error: string };

export function parseTriageInput(raw: unknown): ParseResult {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "Expected a JSON body with symptoms, age, duration and severity." };
  }
  const body = raw as Record<string, unknown>;

  const rawSymptoms = Array.isArray(body.symptoms) ? body.symptoms : [];
  const seen = new Set<string>();
  const symptoms: string[] = [];
  for (const entry of rawSymptoms) {
    if (typeof entry !== "string") continue;
    if (!SYMPTOM_BY_ID[entry] || seen.has(entry)) continue;
    seen.add(entry);
    symptoms.push(entry);
  }
  if (symptoms.length === 0) {
    return { ok: false, error: "Select at least one symptom." };
  }
  if (symptoms.length > MAX_SYMPTOMS) {
    return { ok: false, error: `Select no more than ${MAX_SYMPTOMS} symptoms.` };
  }

  const ageYears = Number(body.ageYears ?? body.age_years);
  const durationDays = Number(body.durationDays ?? body.duration_days);
  const severity = Number(body.severity);

  if (!Number.isFinite(ageYears) || ageYears < AGE_RANGE.min || ageYears > AGE_RANGE.max) {
    return { ok: false, error: `Age must be between ${AGE_RANGE.min} and ${AGE_RANGE.max} years.` };
  }
  if (!Number.isFinite(durationDays) || durationDays < DURATION_RANGE.min || durationDays > DURATION_RANGE.max) {
    return { ok: false, error: `Duration must be between ${DURATION_RANGE.min} and ${DURATION_RANGE.max} days.` };
  }
  if (!Number.isFinite(severity) || severity < SEVERITY_RANGE.min || severity > SEVERITY_RANGE.max) {
    return { ok: false, error: `Severity must be between ${SEVERITY_RANGE.min} and ${SEVERITY_RANGE.max}.` };
  }

  return {
    ok: true,
    value: {
      symptoms,
      ageYears: Math.round(ageYears),
      durationDays: Math.round(durationDays),
      severity: Math.round(severity),
    },
  };
}

export function describeFeature(feature: string): string {
  if (feature.startsWith("symptom:")) {
    return SYMPTOM_BY_ID[feature.slice("symptom:".length)]?.label || feature.slice("symptom:".length);
  }
  if (feature === "age_years") return "Age";
  if (feature === "duration_days") return "How long it has lasted";
  if (feature === "severity") return "Reported severity";
  return feature;
}
