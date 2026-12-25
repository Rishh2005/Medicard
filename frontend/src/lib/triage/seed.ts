import type { TrainingSample } from "./model";
import { SYMPTOM_IDS, type TriageLabel } from "./taxonomy";

interface Archetype {
  label: TriageLabel;
  symptoms: string[];
  ageYears: number;
  durationDays: number;
  severity: number;
  repeats: number;
}

/**
 * Clinician-authored vignettes the first model is fitted on. Each entry is
 * expanded with deterministic jitter so the initial model is not a lookup table.
 */
const ARCHETYPES: Archetype[] = [
  // Emergency
  { label: "emergency", symptoms: ["chest_pain", "shortness_of_breath", "palpitations"], ageYears: 62, durationDays: 0, severity: 9, repeats: 9 },
  { label: "emergency", symptoms: ["one_sided_weakness", "slurred_speech", "confusion"], ageYears: 70, durationDays: 0, severity: 9, repeats: 8 },
  { label: "emergency", symptoms: ["one_sided_weakness", "blurred_vision", "dizziness", "severe_headache"], ageYears: 67, durationDays: 0, severity: 8, repeats: 6 },
  { label: "emergency", symptoms: ["severe_bleeding", "fainting", "dizziness"], ageYears: 41, durationDays: 0, severity: 9, repeats: 7 },
  { label: "emergency", symptoms: ["seizure", "confusion", "fatigue"], ageYears: 36, durationDays: 0, severity: 9, repeats: 7 },
  { label: "emergency", symptoms: ["severe_allergic_reaction", "wheezing", "shortness_of_breath", "rash"], ageYears: 29, durationDays: 0, severity: 9, repeats: 7 },
  { label: "emergency", symptoms: ["high_fever", "confusion", "dehydration", "fatigue"], ageYears: 74, durationDays: 2, severity: 9, repeats: 7 },
  { label: "emergency", symptoms: ["shortness_of_breath", "wheezing", "cough", "high_fever"], ageYears: 55, durationDays: 3, severity: 8, repeats: 6 },
  { label: "emergency", symptoms: ["blood_in_stool", "severe_abdominal_pain", "dizziness"], ageYears: 58, durationDays: 1, severity: 8, repeats: 6 },
  { label: "emergency", symptoms: ["severe_abdominal_pain", "vomiting", "high_fever"], ageYears: 45, durationDays: 2, severity: 8, repeats: 6 },
  { label: "emergency", symptoms: ["suicidal_thoughts", "fatigue"], ageYears: 24, durationDays: 5, severity: 8, repeats: 6 },
  { label: "emergency", symptoms: ["high_fever", "vomiting", "diarrhea", "dehydration"], ageYears: 4, durationDays: 2, severity: 8, repeats: 5 },
  { label: "emergency", symptoms: ["chest_pain", "dizziness", "shortness_of_breath"], ageYears: 57, durationDays: 0, severity: 8, repeats: 6 },

  // Urgent
  { label: "urgent", symptoms: ["high_fever", "cough", "shortness_of_breath", "fatigue"], ageYears: 40, durationDays: 3, severity: 7, repeats: 8 },
  { label: "urgent", symptoms: ["vomiting", "diarrhea", "dehydration", "dizziness"], ageYears: 30, durationDays: 2, severity: 6, repeats: 7 },
  { label: "urgent", symptoms: ["urinary_pain", "mild_fever", "back_pain"], ageYears: 32, durationDays: 3, severity: 6, repeats: 7 },
  { label: "urgent", symptoms: ["severe_headache", "blurred_vision", "nausea"], ageYears: 38, durationDays: 1, severity: 7, repeats: 7 },
  { label: "urgent", symptoms: ["abdominal_pain", "mild_fever", "vomiting", "nausea"], ageYears: 29, durationDays: 2, severity: 6, repeats: 6 },
  { label: "urgent", symptoms: ["wheezing", "cough", "shortness_of_breath"], ageYears: 22, durationDays: 2, severity: 6, repeats: 6 },
  { label: "urgent", symptoms: ["injury", "back_pain", "joint_pain"], ageYears: 44, durationDays: 1, severity: 6, repeats: 6 },
  { label: "urgent", symptoms: ["burn", "injury"], ageYears: 33, durationDays: 0, severity: 6, repeats: 6 },
  { label: "urgent", symptoms: ["high_fever", "fatigue", "mild_fever"], ageYears: 50, durationDays: 3, severity: 7, repeats: 6 },
  { label: "urgent", symptoms: ["palpitations", "dizziness", "fatigue"], ageYears: 46, durationDays: 1, severity: 6, repeats: 6 },

  // Routine
  { label: "routine", symptoms: ["mild_fever", "cough", "sore_throat", "fatigue", "joint_pain"], ageYears: 34, durationDays: 4, severity: 4, repeats: 9 },
  { label: "routine", symptoms: ["runny_nose", "sore_throat", "cough"], ageYears: 28, durationDays: 4, severity: 3, repeats: 9 },
  { label: "routine", symptoms: ["diarrhea", "abdominal_pain", "nausea"], ageYears: 27, durationDays: 2, severity: 4, repeats: 7 },
  { label: "routine", symptoms: ["rash", "joint_pain", "fatigue"], ageYears: 33, durationDays: 5, severity: 3, repeats: 7 },
  { label: "routine", symptoms: ["back_pain", "joint_pain"], ageYears: 44, durationDays: 7, severity: 4, repeats: 6 },
  { label: "routine", symptoms: ["headache", "fatigue", "dizziness"], ageYears: 36, durationDays: 3, severity: 4, repeats: 6 },
  { label: "routine", symptoms: ["urinary_pain"], ageYears: 26, durationDays: 2, severity: 4, repeats: 6 },
  { label: "routine", symptoms: ["cough", "fatigue", "mild_fever"], ageYears: 41, durationDays: 5, severity: 4, repeats: 6 },
  { label: "routine", symptoms: ["mild_fever", "runny_nose", "headache"], ageYears: 31, durationDays: 3, severity: 4, repeats: 6 },

  // Self-care
  { label: "self_care", symptoms: ["runny_nose", "sore_throat"], ageYears: 25, durationDays: 2, severity: 2, repeats: 9 },
  { label: "self_care", symptoms: ["headache", "fatigue"], ageYears: 30, durationDays: 1, severity: 2, repeats: 9 },
  { label: "self_care", symptoms: ["nausea", "abdominal_pain"], ageYears: 24, durationDays: 1, severity: 2, repeats: 7 },
  { label: "self_care", symptoms: ["rash"], ageYears: 22, durationDays: 2, severity: 2, repeats: 6 },
  { label: "self_care", symptoms: ["cough", "runny_nose"], ageYears: 29, durationDays: 3, severity: 2, repeats: 8 },
  { label: "self_care", symptoms: ["fatigue"], ageYears: 30, durationDays: 2, severity: 3, repeats: 5 },
  { label: "self_care", symptoms: ["sore_throat", "headache"], ageYears: 27, durationDays: 2, severity: 2, repeats: 6 },
  { label: "self_care", symptoms: ["runny_nose", "sore_throat", "cough"], ageYears: 27, durationDays: 3, severity: 2, repeats: 10 },
];

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function augment(archetype: Archetype, rng: () => number): TrainingSample {
  const ageJitter = Math.round((rng() - 0.5) * 16);
  const ageYears = clamp(archetype.ageYears + ageJitter, 1, 95);

  const durationFactor = 0.5 + rng();
  const durationDays =
    archetype.durationDays === 0
      ? Math.round(rng() * 0.9)
      : Math.max(1, Math.round(archetype.durationDays * durationFactor));

  const severityJitter = rng() < 0.5 ? 0 : rng() < 0.5 ? 1 : -1;
  const severity = clamp(archetype.severity + severityJitter, 1, 10);

  let symptoms = [...archetype.symptoms];
  if (symptoms.length > 1 && rng() < 0.06) {
    symptoms.splice(Math.floor(rng() * symptoms.length), 1);
  }
  if (rng() < 0.03) {
    const extra = SYMPTOM_IDS[Math.floor(rng() * SYMPTOM_IDS.length)];
    if (!symptoms.includes(extra)) symptoms = [...symptoms, extra];
  }
  if (symptoms.length === 0) symptoms = [archetype.symptoms[0]];

  return { symptoms, ageYears, durationDays, severity, label: archetype.label };
}

export function buildSeedSamples(): TrainingSample[] {
  const rng = mulberry32(0x6d656469);
  const samples: TrainingSample[] = [];
  for (const archetype of ARCHETYPES) {
    for (let i = 0; i < archetype.repeats; i += 1) {
      samples.push(augment(archetype, rng));
    }
  }
  return samples;
}
