"use client";

import { ArrowLeft, CheckCircle2, HeartPulse } from "lucide-react";
import { FormEvent, useState } from "react";
import { type PatientHealthSurvey } from "@/lib/api";

const AGE_GROUPS = ["Under 18", "18–25", "26–35", "36–45", "46–60", "60+"];
const GENDERS = ["Female", "Male", "Non-binary", "Prefer not to say"];
const BLOOD_GROUPS = ["Unknown", "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const CONDITION_OPTIONS = [
  "None",
  "Diabetes",
  "Hypertension / BP",
  "Asthma / Breathing",
  "Heart condition",
  "Thyroid",
  "Migraine",
  "Other",
];
const HEALTH_GOALS = [
  "General checkups & prevention",
  "Manage an ongoing condition",
  "Track medications & allergies",
  "Travel health readiness",
  "Second opinion & specialist care",
  "Family / elder care support",
];

export function PatientHealthSurveyForm({
  initialValue,
  submitLabel = "Save health survey",
  submittingLabel = "Saving…",
  busy = false,
  requireConsent = true,
  onBack,
  onSkip,
  onSubmit,
}: {
  initialValue?: PatientHealthSurvey;
  submitLabel?: string;
  submittingLabel?: string;
  busy?: boolean;
  requireConsent?: boolean;
  onBack?: () => void;
  onSkip?: () => void;
  onSubmit: (survey: PatientHealthSurvey) => void | Promise<void>;
}) {
  const [ageGroup, setAgeGroup] = useState(initialValue?.ageGroup || "26–35");
  const [gender, setGender] = useState(initialValue?.gender || "Prefer not to say");
  const [bloodGroup, setBloodGroup] = useState(initialValue?.bloodGroup || "Unknown");
  const [heightCm, setHeightCm] = useState(
    initialValue?.heightCm !== undefined ? String(initialValue.heightCm) : ""
  );
  const [weightKg, setWeightKg] = useState(
    initialValue?.weightKg !== undefined ? String(initialValue.weightKg) : ""
  );
  const [allergies, setAllergies] = useState(initialValue?.allergies || "");
  const [conditions, setConditions] = useState<string[]>(
    initialValue?.conditions && initialValue.conditions.length > 0
      ? initialValue.conditions
      : ["None"]
  );
  const [currentMedications, setCurrentMedications] = useState(
    initialValue?.currentMedications || ""
  );
  const [smokingStatus, setSmokingStatus] = useState<
    NonNullable<PatientHealthSurvey["smokingStatus"]>
  >(initialValue?.smokingStatus || "prefer_not");
  const [exerciseFrequency, setExerciseFrequency] = useState<
    NonNullable<PatientHealthSurvey["exerciseFrequency"]>
  >(initialValue?.exerciseFrequency || "moderate");
  const [primaryGoal, setPrimaryGoal] = useState(
    initialValue?.primaryGoal || HEALTH_GOALS[0]
  );
  const [emergencyContactName, setEmergencyContactName] = useState(
    initialValue?.emergencyContactName || ""
  );
  const [emergencyContactPhone, setEmergencyContactPhone] = useState(
    initialValue?.emergencyContactPhone || ""
  );
  const [consentGiven, setConsentGiven] = useState(Boolean(initialValue?.consentGiven));
  const [error, setError] = useState("");

  function toggleCondition(option: string) {
    setConditions((prev) => {
      if (option === "None") {
        return prev.includes("None") ? [] : ["None"];
      }
      const withoutNone = prev.filter((item) => item !== "None");
      return withoutNone.includes(option)
        ? withoutNone.filter((item) => item !== option)
        : [...withoutNone, option];
    });
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (requireConsent && !consentGiven) {
      setError("Please confirm that this health summary is for care coordination, not an automated diagnosis.");
      return;
    }

    const parsedHeight = heightCm.trim() === "" ? undefined : Number(heightCm);
    const parsedWeight = weightKg.trim() === "" ? undefined : Number(weightKg);

    const payload: PatientHealthSurvey = {
      ageGroup,
      gender,
      bloodGroup,
      heightCm:
        parsedHeight !== undefined && Number.isFinite(parsedHeight) && parsedHeight >= 30 && parsedHeight <= 260
          ? Math.round(parsedHeight)
          : undefined,
      weightKg:
        parsedWeight !== undefined && Number.isFinite(parsedWeight) && parsedWeight >= 1 && parsedWeight <= 400
          ? Math.round(parsedWeight)
          : undefined,
      allergies: allergies.trim(),
      conditions: conditions.length > 0 ? conditions : ["None"],
      currentMedications: currentMedications.trim(),
      smokingStatus,
      exerciseFrequency,
      primaryGoal,
      emergencyContactName: emergencyContactName.trim(),
      emergencyContactPhone: emergencyContactPhone.trim(),
      consentGiven: consentGiven || !requireConsent,
      completedAt: new Date().toISOString(),
    };

    await onSubmit(payload);
  }

  return (
    <form className="survey-form" onSubmit={handleSubmit}>
      <div className="survey-intro-strip">
        <HeartPulse size={16} aria-hidden="true" />
        <span>
          Quick baseline health check so care teams and your offline emergency card understand you faster. Everything can be updated anytime in your profile.
        </span>
      </div>

      <div className="auth-form-grid">
        <label>
          Age group
          <select
            className="ws-select"
            value={ageGroup}
            onChange={(e) => setAgeGroup(e.target.value)}
          >
            {AGE_GROUPS.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>

        <label>
          Gender
          <select
            className="ws-select"
            value={gender}
            onChange={(e) => setGender(e.target.value)}
          >
            {GENDERS.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="survey-grid-3">
        <label>
          Blood group
          <select
            className="ws-select"
            value={bloodGroup}
            onChange={(e) => setBloodGroup(e.target.value)}
          >
            {BLOOD_GROUPS.map((group) => (
              <option key={group} value={group}>
                {group}
              </option>
            ))}
          </select>
        </label>
        <label>
          Height (cm)
          <input
            type="number"
            min={30}
            max={260}
            placeholder="168"
            value={heightCm}
            onChange={(e) => setHeightCm(e.target.value)}
          />
        </label>
        <label>
          Weight (kg)
          <input
            type="number"
            min={1}
            max={400}
            placeholder="64"
            value={weightKg}
            onChange={(e) => setWeightKg(e.target.value)}
          />
        </label>
      </div>

      <div className="profile-checkbox-block">
        <span className="field-label">Existing health conditions</span>
        <div className="survey-condition-grid">
          {CONDITION_OPTIONS.map((option) => {
            const selected = conditions.includes(option);
            return (
              <button
                key={option}
                type="button"
                className={`profile-toggle-item ${selected ? "selected" : ""}`}
                aria-pressed={selected}
                onClick={() => toggleCondition(option)}
              >
                {option}
              </button>
            );
          })}
        </div>
      </div>

      <div className="auth-form-grid">
        <label>
          Known allergies
          <input
            placeholder="e.g., Penicillin, peanuts, dust (or None)"
            value={allergies}
            onChange={(e) => setAllergies(e.target.value)}
          />
        </label>
        <label>
          Daily medications
          <input
            placeholder="Medication name & dose (or None)"
            value={currentMedications}
            onChange={(e) => setCurrentMedications(e.target.value)}
          />
        </label>
      </div>

      <div className="auth-form-grid">
        <label>
          Smoking / tobacco use
          <select
            className="ws-select"
            value={smokingStatus}
            onChange={(e) =>
              setSmokingStatus(e.target.value as NonNullable<PatientHealthSurvey["smokingStatus"]>)
            }
          >
            <option value="never">Never</option>
            <option value="former">Former</option>
            <option value="occasional">Occasional</option>
            <option value="regular">Regular</option>
            <option value="prefer_not">Prefer not to say</option>
          </select>
        </label>

        <label>
          Weekly exercise
          <select
            className="ws-select"
            value={exerciseFrequency}
            onChange={(e) =>
              setExerciseFrequency(
                e.target.value as NonNullable<PatientHealthSurvey["exerciseFrequency"]>
              )
            }
          >
            <option value="rarely">Rarely</option>
            <option value="light">Light (1–2 days/wk)</option>
            <option value="moderate">Moderate (3–4 days/wk)</option>
            <option value="active">Active (5+ days/wk)</option>
          </select>
        </label>
      </div>

      <label>
        Primary health goal
        <select
          className="ws-select"
          value={primaryGoal}
          onChange={(e) => setPrimaryGoal(e.target.value)}
        >
          {HEALTH_GOALS.map((goal) => (
            <option key={goal} value={goal}>
              {goal}
            </option>
          ))}
        </select>
      </label>

      <div className="auth-form-grid">
        <label>
          Emergency contact name
          <input
            placeholder="Family member or trusted friend"
            value={emergencyContactName}
            onChange={(e) => setEmergencyContactName(e.target.value)}
          />
        </label>
        <label>
          Emergency contact phone
          <input
            type="tel"
            placeholder="+91 98765 43210"
            value={emergencyContactPhone}
            onChange={(e) => setEmergencyContactPhone(e.target.value)}
          />
        </label>
      </div>

      <label className="survey-consent-row">
        <input
          type="checkbox"
          checked={consentGiven}
          onChange={(e) => setConsentGiven(e.target.checked)}
        />
        <span>
          I understand this baseline survey helps MediCard personalize my health overview and emergency card, and is not a medical diagnosis.
        </span>
      </label>

      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}

      <div className="survey-actions-row">
        {onBack && (
          <button type="button" className="secondary-button" onClick={onBack} disabled={busy}>
            <ArrowLeft size={14} aria-hidden="true" /> Back
          </button>
        )}
        <div className="survey-actions-right">
          {onSkip && (
            <button type="button" className="text-button" onClick={onSkip} disabled={busy}>
              Skip for now
            </button>
          )}
          <button type="submit" className="primary-button" disabled={busy}>
            <CheckCircle2 size={15} aria-hidden="true" />
            {busy ? submittingLabel : submitLabel}
          </button>
        </div>
      </div>
    </form>
  );
}
