"use client";

import { ClipboardList, Send } from "lucide-react";
import { useState } from "react";
import { apiPost, type TriageIntake } from "@/lib/triage/client";
import { LABEL_META, PRIORITY_BY_LABEL } from "@/lib/triage/taxonomy";
import type { CareHandoff, TriagePrediction, TriageSession } from "@/lib/triage/types";

interface HandoffPanelProps {
  caseInput: TriageIntake;
  prediction: TriagePrediction;
  session: TriageSession | null;
  handoffs: CareHandoff[];
  onCreated: () => Promise<unknown> | void;
}

const PRIORITY_TONE: Record<string, string> = {
  immediate: "danger",
  urgent: "warn",
  routine: "info",
};

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

export function HandoffPanel({ caseInput, prediction, session, handoffs, onCreated }: HandoffPanelProps) {
  const [facilityName, setFacilityName] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<CareHandoff | null>(null);

  const labelTone = LABEL_META[prediction.label].tone;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const result = await apiPost<{ handoff: CareHandoff }>("/api/v1/triage/handoff", {
        input: caseInput,
        facilityName,
        notes,
      });
      setCreated(result.handoff);
      setNotes("");
      await onCreated();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not create the care handoff.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="panel">
      <div className="panel-heading">
        <div className="icon-tile">
          <ClipboardList size={17} aria-hidden="true" />
        </div>
        <div>
          <h3>Send this case to a care queue</h3>
          <p>
            Adds a handoff to your MediCard care workflows with the suggested route, priority and symptom summary so a
            clinic can pick it up when you arrive.
          </p>
        </div>
      </div>

      {!session?.user ? (
        <p className="triage-feedback-caption">
          Sign in with your Supabase account in the panel beside this one to create a handoff. Handoffs are private to
          the signed-in account.
        </p>
      ) : (
        <form className="triage-handoff-form" onSubmit={handleSubmit}>
          <div className="triage-field">
            <label htmlFor="triage-facility">Facility you plan to visit (optional)</label>
            <input
              id="triage-facility"
              type="text"
              maxLength={160}
              value={facilityName}
              placeholder="e.g. City General Hospital"
              disabled={submitting}
              onChange={(event) => setFacilityName(event.target.value)}
            />
          </div>
          <div className="triage-field">
            <label htmlFor="triage-notes">Note for the receiving team (optional)</label>
            <textarea
              id="triage-notes"
              className="ws-textarea"
              maxLength={500}
              value={notes}
              placeholder="Mobility needs, allergies, transport, preferred language…"
              disabled={submitting}
              onChange={(event) => setNotes(event.target.value)}
            />
          </div>
          <div className="triage-handoff-actions">
            <button type="submit" className="primary-button" disabled={submitting}>
              <Send size={15} aria-hidden="true" />
              <span>{submitting ? "Creating handoff…" : `Create ${LABEL_META[prediction.label].title.toLowerCase()} handoff`}</span>
            </button>
            <span className={`triage-priority-pill tone-${PRIORITY_TONE[PRIORITY_BY_LABEL[prediction.label]] || labelTone}`}>
              Priority {PRIORITY_BY_LABEL[prediction.label]}
            </span>
          </div>
          {error && (
            <p className="triage-inline-error" role="alert">
              {error}
            </p>
          )}
        </form>
      )}

      {created && (
        <p className="verified-result" role="status">
          <span>
            Handoff created — {created.route} · priority {created.priority} · {formatWhen(created.createdAt)}
          </span>
        </p>
      )}

      {session?.user && (
        <div className="triage-handoff-history">
          <h4>Your recent handoffs</h4>
          {handoffs.length === 0 ? (
            <p className="triage-feedback-caption">No handoffs yet. Create one above to see it here.</p>
          ) : (
            <ul className="ws-list">
              {handoffs.map((handoff) => (
                <li key={handoff.id} className="ws-item compact">
                  <div className="ws-item-head">
                    <b>{handoff.title}</b>
                    <small>{formatWhen(handoff.createdAt)}</small>
                  </div>
                  <p>
                    {handoff.route}
                    {handoff.facilityName ? ` · ${handoff.facilityName}` : ""} · {handoff.status}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
