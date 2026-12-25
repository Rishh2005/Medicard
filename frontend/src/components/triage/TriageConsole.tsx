"use client";

import { Activity, AlertTriangle, Loader2, RotateCcw, Stethoscope } from "lucide-react";
import { useState } from "react";
import useSWR from "swr";
import { apiGet, apiPost, type TriageIntake } from "@/lib/triage/client";
import { MAX_SYMPTOMS, type TriageLabel } from "@/lib/triage/taxonomy";
import type { CareHandoff, ModelOverview, TriagePrediction, TriageSession } from "@/lib/triage/types";
import { DispositionResult, type FeedbackState } from "./DispositionResult";
import { HandoffPanel } from "./HandoffPanel";
import { IntakeFields } from "./IntakeFields";
import { ModelCard } from "./ModelCard";
import { ReviewerPanel } from "./ReviewerPanel";
import { SymptomPicker } from "./SymptomPicker";

interface TriageConsoleProps {
  authError?: boolean;
}

const EMPTY_FEEDBACK: FeedbackState = {
  submitting: false,
  recordedLabel: null,
  message: null,
  error: null,
};

interface FeedbackResponse {
  retrained: boolean;
  model: ModelOverview;
}

export function TriageConsole({ authError = false }: TriageConsoleProps) {
  const {
    data: session,
    mutate: mutateSession,
    isLoading: sessionLoading,
  } = useSWR<TriageSession>("/api/v1/triage/session", apiGet);
  const {
    data: modelResponse,
    mutate: mutateModel,
    isLoading: modelLoading,
    error: modelError,
  } = useSWR<{ model: ModelOverview }>("/api/v1/triage/model", apiGet);
  const { data: handoffResponse, mutate: mutateHandoffs } = useSWR<{ handoffs: CareHandoff[] }>(
    session?.user ? "/api/v1/triage/handoff" : null,
    apiGet,
  );

  const [selected, setSelected] = useState<string[]>([]);
  const [ageYears, setAgeYears] = useState("34");
  const [durationDays, setDurationDays] = useState("2");
  const [severity, setSeverity] = useState(5);

  const [predicting, setPredicting] = useState(false);
  const [predictError, setPredictError] = useState<string | null>(null);
  const [prediction, setPrediction] = useState<TriagePrediction | null>(null);
  const [caseInput, setCaseInput] = useState<TriageIntake | null>(null);
  const [feedback, setFeedback] = useState<FeedbackState>(EMPTY_FEEDBACK);

  const overview = modelResponse?.model ?? null;
  const handoffs = handoffResponse?.handoffs ?? [];

  function toggleSymptom(symptomId: string) {
    setPredictError(null);
    setSelected((current) => {
      if (current.includes(symptomId)) return current.filter((id) => id !== symptomId);
      if (current.length >= MAX_SYMPTOMS) {
        setPredictError(`You can pick up to ${MAX_SYMPTOMS} symptoms. Remove one to add another.`);
        return current;
      }
      return [...current, symptomId];
    });
  }

  function resetCase() {
    setSelected([]);
    setAgeYears("34");
    setDurationDays("2");
    setSeverity(5);
    setPrediction(null);
    setCaseInput(null);
    setPredictError(null);
    setFeedback(EMPTY_FEEDBACK);
  }

  async function handleAssess(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (selected.length === 0) {
      setPredictError("Select at least one symptom to score this case.");
      return;
    }
    const age = Number(ageYears);
    const duration = Number(durationDays);
    if (!Number.isFinite(age) || age < 0 || age > 120) {
      setPredictError("Enter an age between 0 and 120 years.");
      return;
    }
    if (!Number.isFinite(duration) || duration < 0) {
      setPredictError("Enter how many days the symptoms have lasted (0 or more).");
      return;
    }

    const input: TriageIntake = {
      symptoms: selected,
      ageYears: Math.round(age),
      durationDays: Math.round(duration),
      severity,
    };

    setPredicting(true);
    setPredictError(null);
    setFeedback(EMPTY_FEEDBACK);
    try {
      const result = await apiPost<{ prediction: TriagePrediction }>("/api/v1/triage/predict", input);
      setPrediction(result.prediction);
      setCaseInput(input);
    } catch (reason) {
      setPredictError(reason instanceof Error ? reason.message : "Could not score this case.");
    } finally {
      setPredicting(false);
    }
  }

  async function handleFeedback(label: TriageLabel) {
    if (!caseInput) return;
    setFeedback({ submitting: true, recordedLabel: null, message: null, error: null });
    try {
      const result = await apiPost<FeedbackResponse>("/api/v1/triage/feedback", { input: caseInput, label });
      await mutateModel({ model: result.model }, { revalidate: false });
      const nextVersion = result.model.active?.version;
      const message = result.retrained
        ? `The model retrained as v${nextVersion} with all ${result.model.counts.total} cases.`
        : `Correction stored — ${result.model.counts.pendingFeedback} of ${result.model.retrainAfter} needed before the next retrain.`;
      setFeedback({ submitting: false, recordedLabel: label, message, error: null });
    } catch (reason) {
      setFeedback({
        submitting: false,
        recordedLabel: null,
        message: null,
        error: reason instanceof Error ? reason.message : "Could not record the correction.",
      });
    }
  }

  async function refreshSession() {
    await mutateSession();
    await mutateHandoffs();
  }

  async function refreshHandoffs() {
    await mutateHandoffs();
  }

  return (
    <div className="triage-page">
      <header className="welcome-row triage-hero">
        <div>
          <p className="eyebrow">MediCard · Symptom triage</p>
          <h1>Symptom triage console</h1>
          <p className="muted">
            Choose the symptoms that apply, answer three short questions, and get a suggested urgency level from a
            small model trained on clinician-authored cases. Clinicians can correct the result and retrain it.
          </p>
        </div>
        {overview?.active && (
          <div className="triage-version-pill">
            <Activity size={14} aria-hidden="true" />
            <span>
              Model v{overview.active.version} · {Math.round(overview.active.metrics.accuracy * 100)}% validation
              accuracy
            </span>
          </div>
        )}
      </header>

      <div className="notice-banner" role="note">
        <AlertTriangle size={17} aria-hidden="true" />
        <p>
          <b>Decision support, not a diagnosis.</b> This score only ranks urgency — it cannot rule anything out. If you
          or the person you are helping has chest pain, trouble breathing, stroke signs, heavy bleeding, or you feel
          unsafe, contact emergency services now instead of waiting for a score.
        </p>
      </div>

      <div className="triage-grid">
        <div className="triage-col">
          <form className="panel triage-intake" aria-label="Symptom intake" onSubmit={handleAssess}>
            <div className="panel-heading">
              <div className="icon-tile">
                <Stethoscope size={17} aria-hidden="true" />
              </div>
              <div>
                <h3>What is going on?</h3>
                <p>
                  Tap every symptom that fits. Red dots mark red-flag symptoms that always route to emergency care.
                </p>
              </div>
            </div>

            <SymptomPicker selected={selected} onToggle={toggleSymptom} disabled={predicting} />

            <IntakeFields
              ageYears={ageYears}
              durationDays={durationDays}
              severity={severity}
              onAgeChange={setAgeYears}
              onDurationChange={setDurationDays}
              onSeverityChange={setSeverity}
              disabled={predicting}
            />

            <div className="triage-actions">
              <button type="submit" className="primary-button" disabled={predicting}>
                {predicting ? (
                  <>
                    <Loader2 size={15} className="triage-spin" aria-hidden="true" />
                    <span>Scoring symptoms…</span>
                  </>
                ) : (
                  <span>Suggest disposition</span>
                )}
              </button>
              <button type="button" className="secondary-button" onClick={resetCase} disabled={predicting}>
                <RotateCcw size={14} aria-hidden="true" />
                <span>Clear</span>
              </button>
              <span className="triage-selected-count" aria-live="polite">
                {selected.length} symptom{selected.length === 1 ? "" : "s"} selected
              </span>
            </div>

            {predictError && (
              <p className="triage-inline-error" role="alert">
                {predictError}
              </p>
            )}

            <p className="triage-privacy-line">
              Answers are used to score this case and are not stored unless you create a handoff, or a clinician records
              a correction for it.
            </p>
          </form>

          {prediction && caseInput && (
            <DispositionResult
              prediction={prediction}
              session={session ?? null}
              feedback={feedback}
              onFeedback={(label) => void handleFeedback(label)}
            />
          )}

          {prediction && caseInput && (
            <HandoffPanel
              caseInput={caseInput}
              prediction={prediction}
              session={session ?? null}
              handoffs={handoffs}
              onCreated={refreshHandoffs}
            />
          )}
        </div>

        <div className="triage-col">
          <ModelCard
            overview={overview}
            loading={modelLoading}
            error={modelError instanceof Error ? modelError.message : modelError ? String(modelError) : null}
            onRetry={() => void mutateModel()}
          />
          <ReviewerPanel
            session={session ?? null}
            loading={sessionLoading}
            authError={authError}
            onSessionChange={refreshSession}
          />
        </div>
      </div>
    </div>
  );
}
