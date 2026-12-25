"use client";

import { Check, Clock, ShieldAlert } from "lucide-react";
import {
  LABEL_META,
  SYMPTOM_BY_ID,
  TRIAGE_LABELS,
  type TriageLabel,
} from "@/lib/triage/taxonomy";
import type { TriagePrediction, TriageSession } from "@/lib/triage/types";

export interface FeedbackState {
  submitting: boolean;
  recordedLabel: TriageLabel | null;
  message: string | null;
  error: string | null;
}

interface DispositionResultProps {
  prediction: TriagePrediction;
  session: TriageSession | null;
  feedback: FeedbackState;
  onFeedback: (label: TriageLabel) => void;
}

function formatTrainedAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "recently";
  return date.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

export function DispositionResult({ prediction, session, feedback, onFeedback }: DispositionResultProps) {
  const meta = LABEL_META[prediction.label];
  const confidencePct = Math.round(prediction.confidence * 100);
  const spectrumLabel = TRIAGE_LABELS.map(
    (label) => `${LABEL_META[label].title} ${Math.round((prediction.probabilities[label] ?? 0) * 100)} percent`,
  ).join(", ");

  return (
    <section className={`panel triage-verdict tone-${meta.tone}`} aria-live="polite">
      <div className="triage-verdict-head">
        <div>
          <p className="eyebrow">Suggested disposition</p>
          <h2>{meta.title}</h2>
          <p className="triage-window">
            <Clock size={14} aria-hidden="true" />
            <span>{meta.window}</span>
          </p>
        </div>
        <div className="triage-confidence" aria-label={`Model confidence ${confidencePct} percent`}>
          <b>{confidencePct}%</b>
          <small>model confidence</small>
        </div>
      </div>

      <p className="triage-guidance">{meta.guidance}</p>

      {prediction.overridden && (
        <div className="triage-override" role="status">
          <ShieldAlert size={16} aria-hidden="true" />
          <span>
            Safety rule applied:{" "}
            <b>{prediction.redFlags.map((id) => SYMPTOM_BY_ID[id]?.label || id).join(", ")}</b> always routes to
            emergency, whatever the model score says.
          </span>
        </div>
      )}

      <div className="triage-spectrum">
        <div className="triage-stack" role="img" aria-label={`Disposition spectrum: ${spectrumLabel}`}>
          {TRIAGE_LABELS.map((label) => (
            <span
              key={label}
              className={`triage-stack-seg tone-${LABEL_META[label].tone} ${
                label === prediction.label ? "is-winner" : ""
              }`}
              style={{ flexGrow: Math.max(prediction.probabilities[label] ?? 0, 0.03) }}
            />
          ))}
        </div>
        <ul className="triage-legend">
          {TRIAGE_LABELS.map((label) => (
            <li key={label} className={label === prediction.label ? "is-winner" : undefined}>
              <span className={`triage-legend-dot tone-${LABEL_META[label].tone}`} aria-hidden="true" />
              <span className="triage-legend-name">{LABEL_META[label].title}</span>
              <span className="triage-legend-pct">
                {Math.round((prediction.probabilities[label] ?? 0) * 100)}%
              </span>
            </li>
          ))}
        </ul>
      </div>

      {prediction.drivers.length > 0 && (
        <div className="triage-drivers">
          <h3>Features that lifted {meta.title.toLowerCase()}</h3>
          <ul>
            {prediction.drivers.map((driver) => (
              <li key={driver.label}>{driver.label}</li>
            ))}
          </ul>
        </div>
      )}

      <p className="triage-model-line">
        Model v{prediction.model.version} · trained {formatTrainedAt(prediction.model.trainedAt)} ·{" "}
        {prediction.model.sampleCount} training cases · validation accuracy{" "}
        {Math.round(prediction.model.accuracy * 100)}%
      </p>

      <div className="triage-feedback">
        <h3>Clinician review</h3>
        {session?.user?.canReview ? (
          feedback.recordedLabel ? (
            <p className="verified-result">
              <Check size={15} aria-hidden="true" />
              <span>
                Recorded as {LABEL_META[feedback.recordedLabel].title}. {feedback.message}
              </span>
            </p>
          ) : (
            <>
              <p className="triage-feedback-caption">
                Pick the disposition a clinician would assign to this case. Corrections are stored with your reviewer
                ID and retrain the shared model once enough collect.
              </p>
              <div className="triage-feedback-actions">
                {TRIAGE_LABELS.map((label) => (
                  <button
                    key={label}
                    type="button"
                    className={`triage-feedback-btn tone-${LABEL_META[label].tone} ${
                      label === prediction.label ? "is-model" : ""
                    }`}
                    disabled={feedback.submitting}
                    onClick={() => onFeedback(label)}
                  >
                    <span>{LABEL_META[label].title}</span>
                    {label === prediction.label && <small>model pick</small>}
                  </button>
                ))}
              </div>
            </>
          )
        ) : session?.user ? (
          <p className="triage-feedback-caption">
            Signed in as {session.user.email} ({session.user.role}). Reviewer corrections are limited to clinician and
            care-coordinator accounts.
          </p>
        ) : (
          <p className="triage-feedback-caption">
            Sign in with a clinician account to agree with or override this disposition.
          </p>
        )}

        {feedback.error && (
          <p className="triage-inline-error" role="alert">
            {feedback.error}
          </p>
        )}
      </div>
    </section>
  );
}
