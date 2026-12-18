"use client";

import dynamic from "next/dynamic";
import {
  Activity,
  ArrowUpRight,
  BadgeCheck,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Fingerprint,
  Layers,
  LockKeyhole,
  MapPin,
  ScanLine,
  ShieldCheck,
  Stethoscope,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { FormEvent, useEffect, useRef, useState } from "react";
import { apiRequest, RoutingResult } from "@/lib/api";
import { CareWorkflowRecord } from "@/lib/firebase";
import { useMediCard } from "@/components/MediCardProvider";

function Scanner({ onScan, onError }: { onScan: (value: string) => void; onError: (message: string) => void }) {
  const onScanRef = useRef(onScan);
  const onErrorRef = useRef(onError);
  onScanRef.current = onScan;
  onErrorRef.current = onError;
  useEffect(() => {
    let scanner: import("html5-qrcode").Html5QrcodeScanner | undefined;
    let cancelled = false;
    void import("html5-qrcode")
      .then(({ Html5QrcodeScanner }) => {
        if (cancelled) return;
        scanner = new Html5QrcodeScanner("identity-qr-reader", { fps: 8, qrbox: { width: 220, height: 220 } }, false);
        scanner.render(
          (text) => {
            onScanRef.current(text);
            void scanner?.clear();
          },
          (message) => {
            if (message.includes("NotAllowedError") || message.includes("NotFoundError")) {
              onErrorRef.current("Camera access is unavailable or was denied.");
            }
          }
        );
      })
      .catch(() => {
        if (!cancelled) onErrorRef.current("QR scanner could not be initialized.");
      });
    return () => {
      cancelled = true;
      void scanner?.clear();
    };
  }, []);
  return <div id="identity-qr-reader" className="qr-reader" />;
}

const QrScanner = dynamic(() => Promise.resolve(Scanner), {
  ssr: false,
  loading: () => <div className="scanner-placeholder">Camera scanner loading…</div>,
});

type RecordResult = { total: number; entry: Array<{ resource: { resourceType?: string } }> };
type IdentityResult = {
  verified: boolean;
  issuer: string;
  subject_ref: string;
  expires_at: number;
  envelope?: { ciphertext: string; nonce: string };
};

export default function ClinicalPage() {
  const router = useRouter();
  const {
    firebaseUser,
    clinicalToken,
    selectedFacility,
    setSelectedFacility,
    activeRoute,
    setActiveRoute,
    workflows,
    saveWorkflow,
    advanceWorkflow,
    deleteWorkflow,
    setGlobalError,
  } = useMediCard();

  const [patientId, setPatientId] = useState("");
  const [records, setRecords] = useState<RecordResult | null>(null);
  const [identityInput, setIdentityInput] = useState("");
  const [identity, setIdentity] = useState<IdentityResult | null>(null);
  const [qrEnvelope, setQrEnvelope] = useState("");
  const [routeFlags, setRouteFlags] = useState({
    red_flag: false,
    urgent_review: false,
    routine_review: true,
  });
  const [landmarks, setLandmarks] = useState("");
  const [scannerOpen, setScannerOpen] = useState(false);
  const [busy, setBusy] = useState("");
  const [workflowTitle, setWorkflowTitle] = useState("");
  const [workflowNotes, setWorkflowNotes] = useState("");
  const [ingestPatientId, setIngestPatientId] = useState("");
  const [ingestNote, setIngestNote] = useState("");
  const [storedRecordMsg, setStoredRecordMsg] = useState("");

  async function runAction(action: string, operation: () => Promise<void>) {
    setBusy(action);
    setGlobalError("");
    try {
      await operation();
    } catch (reason) {
      setGlobalError(reason instanceof Error ? reason.message : "The request failed");
    } finally {
      setBusy("");
    }
  }

  function lookup(event: FormEvent) {
    event.preventDefault();
    if (!clinicalToken) {
      setGlobalError("Clinical API token unavailable. Please sign in again.");
      return;
    }
    void runAction("records", async () => {
      const result = await apiRequest<RecordResult>("/clinical/records/lookup", clinicalToken, {
        patient_id: patientId,
      });
      setRecords(result);
    });
  }

  function storeFhirBundle(event: FormEvent) {
    event.preventDefault();
    const targetId = ingestPatientId.trim();
    if (!targetId) return;
    if (!clinicalToken) {
      setGlobalError("Clinical API token unavailable. Please sign in again.");
      return;
    }
    void runAction("storeBundle", async () => {
      setStoredRecordMsg("");
      const bundle = {
        resourceType: "Bundle",
        type: "collection",
        entry: [
          {
            resource: {
              resourceType: "Patient",
              id: targetId,
            },
          },
          ...(ingestNote.trim()
            ? [
                {
                  resource: {
                    resourceType: "Observation",
                    status: "final",
                    code: { text: ingestNote.trim() },
                  },
                },
              ]
            : []),
        ],
      };
      const stored = await apiRequest<{ status: string; record_id: number }>(
        "/clinical/records",
        clinicalToken,
        bundle
      );
      setStoredRecordMsg(`Encrypted FHIR bundle stored (record #${stored.record_id}) for "${targetId}".`);
      setPatientId(targetId);
      setIngestNote("");
      const refreshed = await apiRequest<RecordResult>("/clinical/records/lookup", clinicalToken, {
        patient_id: targetId,
      });
      setRecords(refreshed);
    });
  }

  function routeCase(event: FormEvent) {
    event.preventDefault();
    if (!clinicalToken) {
      setGlobalError("Clinical API token unavailable. Please sign in again.");
      return;
    }
    void runAction("routing", async () => {
      const body: Record<string, unknown> = { ...routeFlags };
      if (landmarks.trim()) body.mobility_observations = JSON.parse(landmarks);
      const routed = await apiRequest<RoutingResult>("/clinical/route", clinicalToken, body);
      setActiveRoute(routed);
    });
  }

  function verifyIdentity(envelopeText = identityInput) {
    if (!clinicalToken) {
      setGlobalError("Clinical API token unavailable. Please sign in again.");
      return;
    }
    void runAction("identity", async () => {
      const envelope = JSON.parse(envelopeText);
      const result = await apiRequest<IdentityResult>("/identity/verify", clinicalToken, { envelope });
      setIdentity(result);
      setQrEnvelope(JSON.stringify(envelope));
      setIdentityInput(envelopeText);
    });
  }

  function createIdentityQr() {
    if (!clinicalToken) {
      setGlobalError("Clinical API token unavailable. Please sign in again.");
      return;
    }
    void runAction("identity", async () => {
      const credential = JSON.parse(identityInput);
      const result = await apiRequest<IdentityResult>("/identity/qr", clinicalToken, { credential });
      if (!result.envelope) throw new Error("The verified credential did not produce an encrypted QR envelope");
      const serialized = JSON.stringify(result.envelope);
      setQrEnvelope(serialized);
      setIdentity(result);
      setIdentityInput(serialized);
    });
  }

  function generateSampleCredential() {
    if (!clinicalToken) {
      setGlobalError("Clinical API token unavailable. Please sign in again.");
      return;
    }
    void runAction("identity", async () => {
      const result = await apiRequest<{ credential: Record<string, unknown> }>(
        "/identity/sample",
        clinicalToken,
        {}
      );
      setIdentityInput(JSON.stringify(result.credential, null, 2));
      setIdentity(null);
      setQrEnvelope("");
    });
  }

  async function handleSaveWorkflow(event: FormEvent) {
    event.preventDefault();
    if (!firebaseUser) return;
    await runAction("saveWorkflow", async () => {
      await saveWorkflow({
        title: workflowTitle || `${activeRoute?.priority || "routine"} coordination workflow`,
        priority: (activeRoute?.priority as "routine" | "urgent" | "immediate") || "routine",
        route:
          (activeRoute?.route as
            | "routine_review_queue"
            | "urgent_clinician_review"
            | "immediate_clinician_review") || "routine_review_queue",
        facilityName: selectedFacility?.name,
        facilityAddress: selectedFacility?.address,
        notes: workflowNotes,
      });
      setWorkflowTitle("");
      setWorkflowNotes("");
    });
  }

  return (
    <div>
      <div className="welcome-row">
        <div>
          <p className="eyebrow">FHIR · SOVEREIGN IDENTITY · ROUTING</p>
          <h1>Clinical &amp; Identity</h1>
          <p className="muted">
            Retrieve encrypted FHIR bundles, verify issuer-signed QR envelopes, compute clinician review queues, and manage persisted workflows.
          </p>
        </div>
        <Link href="/scheduling" className="secondary-button">
          <CalendarClock size={14} /> Open Scheduling Hub
        </Link>
      </div>

      <div className="workspace-grid">
        <article className="panel records-panel">
          <div className="panel-heading">
            <div className="icon-tile">
              <ClipboardList size={18} />
            </div>
            <div>
              <h3>Clinical records</h3>
              <p>Retrieve an encrypted FHIR record by patient resource ID.</p>
            </div>
          </div>
          <form className="inline-form" onSubmit={lookup}>
            <label className="sr-only" htmlFor="patient-id">
              FHIR Patient resource ID
            </label>
            <input
              id="patient-id"
              placeholder="Enter FHIR Patient resource ID"
              value={patientId}
              onChange={(event) => setPatientId(event.target.value)}
              required
              maxLength={128}
            />
            <button className="primary-button" disabled={busy === "records"}>
              {busy === "records" ? "Searching…" : "Search"}
              <ArrowUpRight size={15} />
            </button>
          </form>
          {records && (
            <div className="result-box">
              <div className="result-title">
                <span className="result-icon">
                  <ClipboardList size={15} />
                </span>
                <b>
                  {records.total} record bundle{records.total === 1 ? "" : "s"} found
                </b>
              </div>
              <p>
                {records.entry.map((item) => item.resource.resourceType ?? "FHIR resource").join(" · ") ||
                  "No resources returned"}
              </p>
              <small>Protected resource content is not rendered in this dashboard.</small>
            </div>
          )}
          <details className="scanner-details">
            <summary>
              <LockKeyhole size={14} /> Store encrypted FHIR bundle
            </summary>
            <form className="ws-form-card mt-form" onSubmit={storeFhirBundle}>
              <label className="field-label" htmlFor="ingest-patient-id">
                Patient resource ID
              </label>
              <input
                id="ingest-patient-id"
                required
                maxLength={128}
                placeholder="e.g., patient-99"
                value={ingestPatientId}
                onChange={(e) => setIngestPatientId(e.target.value)}
              />
              <label className="field-label" htmlFor="ingest-note">
                Observation / administrative summary
              </label>
              <input
                id="ingest-note"
                maxLength={240}
                placeholder="e.g., Routine mobility check completed"
                value={ingestNote}
                onChange={(e) => setIngestNote(e.target.value)}
              />
              <button
                type="submit"
                className="secondary-button route-button"
                disabled={busy === "storeBundle" || !ingestPatientId.trim()}
              >
                {busy === "storeBundle" ? "Encrypting & storing…" : "Encrypt & store FHIR bundle"}
              </button>
              {storedRecordMsg && <small className="executed-badge">{storedRecordMsg}</small>}
            </form>
          </details>
          <div className="panel-foot">
            <LockKeyhole size={14} /> Access requires the <code>records:read</code> and <code>records:write</code> scopes
          </div>
        </article>

        <article className="panel identity-panel">
          <div className="panel-heading">
            <div className="icon-tile violet">
              <Fingerprint size={18} />
            </div>
            <div>
              <h3>Sovereign identity</h3>
              <p>Verify a trusted issuer&apos;s encrypted QR credential.</p>
            </div>
          </div>
          <label className="field-label" htmlFor="credential-envelope">
            Issuer-signed credential JSON or encrypted QR envelope
          </label>
          <textarea
            id="credential-envelope"
            className="credential-input"
            placeholder='{"issuer":"…","subject":"…","expires_at":…,"signature":"…"}'
            value={identityInput}
            onChange={(event) => setIdentityInput(event.target.value)}
          />
          <div className="identity-actions">
            <button
              type="button"
              className="secondary-button"
              onClick={generateSampleCredential}
              disabled={busy === "identity"}
            >
              <BadgeCheck size={15} />
              Issue sample credential
            </button>
            <button
              type="button"
              className="secondary-button"
              onClick={createIdentityQr}
              disabled={!identityInput.trim() || busy === "identity"}
            >
              <Fingerprint size={15} />
              Create encrypted QR
            </button>
            <button
              type="button"
              className="secondary-button"
              onClick={() => verifyIdentity()}
              disabled={!identityInput.trim() || busy === "identity"}
            >
              <ScanLine size={15} />
              Verify envelope
            </button>
            <button
              type="button"
              className="text-button"
              onClick={() => {
                setIdentityInput("");
                setQrEnvelope("");
                setIdentity(null);
              }}
            >
              Clear
            </button>
          </div>
          {qrEnvelope && (
            <div className="qr-preview">
              <QRCodeSVG value={qrEnvelope} size={86} bgColor="#ffffff" fgColor="#08111f" level="M" />
              <span>
                <b>Encrypted credential QR</b>
                <small>Issuer signature verified · Scan to verify again</small>
              </span>
            </div>
          )}
          <details
            className="scanner-details"
            onToggle={(event) => setScannerOpen(event.currentTarget.open)}
          >
            <summary>
              <ScanLine size={14} /> Scan a QR with this device
            </summary>
            {scannerOpen && <QrScanner onScan={(value) => verifyIdentity(value)} onError={setGlobalError} />}
          </details>
          {identity && (
            <div className="verified-result">
              <BadgeCheck size={17} />
              <span>
                <b>Credential verified</b>
                <small>
                  Issuer: {identity.issuer} · Expires {new Date(identity.expires_at * 1000).toLocaleString()}
                </small>
              </span>
            </div>
          )}
          <div className="panel-foot">
            <ShieldCheck size={14} /> Signature, issuer, and expiry are checked server-side
          </div>
        </article>

        <article className="panel routing-panel">
          <div className="panel-heading">
            <div className="icon-tile green">
              <Stethoscope size={18} />
            </div>
            <div>
              <h3>Clinical review routing</h3>
              <p>Send explicit clinician-entered flags to the review workflow.</p>
            </div>
          </div>
          <form onSubmit={routeCase}>
            <div className="flag-list">
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={routeFlags.red_flag}
                  onChange={(event) =>
                    setRouteFlags({ ...routeFlags, red_flag: event.target.checked })
                  }
                />
                <span>
                  <b>Immediate review flag</b>
                  <small>Submitted by a clinician; not inferred by AI.</small>
                </span>
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={routeFlags.urgent_review}
                  onChange={(event) =>
                    setRouteFlags({ ...routeFlags, urgent_review: event.target.checked })
                  }
                />
                <span>
                  <b>Urgent review requested</b>
                  <small>Prioritizes a clinician review queue.</small>
                </span>
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={routeFlags.routine_review}
                  onChange={(event) =>
                    setRouteFlags({ ...routeFlags, routine_review: event.target.checked })
                  }
                />
                <span>
                  <b>Routine review requested</b>
                  <small>Routes for standard clinician follow-up.</small>
                </span>
              </label>
            </div>
            <label className="field-label" htmlFor="landmarks">
              Optional normalized movement landmarks (JSON)
            </label>
            <textarea
              id="landmarks"
              className="landmark-input"
              placeholder='[{"x":0.2,"y":0.3},{"x":0.5,"y":0.4},{"x":0.8,"y":0.2}]'
              value={landmarks}
              onChange={(event) => setLandmarks(event.target.value)}
            />
            <button className="primary-button route-button" disabled={busy === "routing"}>
              {busy === "routing" ? "Routing…" : "Create review route"}
              <ArrowUpRight size={15} />
            </button>
          </form>
          {activeRoute && (
            <div className={`routing-result ${activeRoute.priority}`}>
              <div className="routing-result-top">
                <span>
                  <span className="live-dot" />
                  {activeRoute.priority} priority
                </span>
                <b>{activeRoute.route.replaceAll("_", " ")}</b>
              </div>
              <p>{activeRoute.reasons.join(", ").replaceAll("_", " ")}</p>
              {activeRoute.biomechanics && (
                <small>
                  Geometry only: {activeRoute.biomechanics.landmark_count} landmarks · path length{" "}
                  {activeRoute.biomechanics.normalized_path_length}
                </small>
              )}
              <div className="ws-item-actions mt-form">
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => router.push("/scheduling")}
                >
                  <CalendarClock size={13} /> Schedule Follow-Up
                </button>
              </div>
              <div className="result-disclaimer">No diagnosis generated · clinician review required</div>
            </div>
          )}
          <div className="panel-foot">
            <Activity size={14} /> Transparent rules · no trained diagnostic model
          </div>
        </article>

        {firebaseUser && (
          <article className="panel">
            <div className="panel-heading">
              <div className="icon-tile">
                <Layers size={18} />
              </div>
              <div>
                <h3>Persisted Care Workflows</h3>
                <p>Save non-PHI operational follow-ups with attached public facilities and schedule links.</p>
              </div>
            </div>

            <form className="ws-form-card" onSubmit={(e) => void handleSaveWorkflow(e)}>
              <label className="field-label" htmlFor="wf-title">
                Workflow title
              </label>
              <input
                id="wf-title"
                required
                maxLength={140}
                placeholder="e.g., Afternoon clinic referral triage"
                value={workflowTitle}
                onChange={(e) => setWorkflowTitle(e.target.value)}
              />
              {selectedFacility && (
                <div className="selected-facility-pill">
                  <span>
                    <MapPin size={12} /> Attached facility: {selectedFacility.name}
                  </span>
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => setSelectedFacility(null)}
                  >
                    Clear
                  </button>
                </div>
              )}
              <label className="field-label" htmlFor="wf-notes">
                Coordination notes (no patient PII)
              </label>
              <textarea
                id="wf-notes"
                className="ws-textarea"
                maxLength={1000}
                placeholder="Operational checklist or handoff reminder…"
                value={workflowNotes}
                onChange={(e) => setWorkflowNotes(e.target.value)}
              />
              <button type="submit" className="primary-button route-button" disabled={busy === "saveWorkflow"}>
                {busy === "saveWorkflow" ? "Saving…" : "Save care workflow"}
              </button>
            </form>

            {workflows.length === 0 ? (
              <div className="empty-state-box mt-form">
                <Layers size={16} />
                <p>No saved care workflows yet.</p>
              </div>
            ) : (
              <ul className="ws-list">
                {workflows.map((wf: CareWorkflowRecord) => (
                  <li key={wf.id} className="ws-item">
                    <div className="ws-item-head">
                      <b>{wf.title}</b>
                      <small>
                        {wf.priority} · {wf.status.replace("_", " ")}
                      </small>
                    </div>
                    {wf.facilityName && <p>Facility: {wf.facilityName}</p>}
                    {wf.notes && <p>{wf.notes}</p>}
                    <div className="ws-item-actions">
                      {wf.status !== "completed" ? (
                        <button
                          type="button"
                          className="secondary-button"
                          onClick={() => void runAction("updateWorkflow", () => advanceWorkflow(wf))}
                        >
                          <CheckCircle2 size={12} />
                          {wf.status === "open" ? "Start progress" : "Mark completed"}
                        </button>
                      ) : (
                        <span className="executed-badge">Completed (locked)</span>
                      )}
                      <Link href="/scheduling" className="text-button">
                        <CalendarClock size={12} /> Schedule
                      </Link>
                      <button
                        type="button"
                        className="text-button danger-text"
                        onClick={() => void runAction("deleteWorkflow", () => deleteWorkflow(wf.id))}
                      >
                        <Trash2 size={12} /> Remove
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </article>
        )}
      </div>
    </div>
  );
}
