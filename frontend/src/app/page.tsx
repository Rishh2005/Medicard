"use client";

import {
  AlertTriangle,
  ArrowUpRight,
  BadgeCheck,
  BedDouble,
  Bot,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Droplets,
  HeartPulse,
  MapPin,
  Mic,
  PhoneCall,
  Pill,
  ShieldAlert,
  Stethoscope,
  Trash2,
  UserRound,
  UsersRound,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useMediCard } from "@/components/MediCardProvider";
import type { PatientHealthSurvey } from "@/lib/api";

interface PreviewPatient {
  id: string;
  displayName: string;
  city?: string;
  state?: string;
  healthSurvey?: PatientHealthSurvey;
}

export default function OverviewPage() {
  const {
    accountUser,
    accountType,
    userProfile,
    clinicalToken,
    firebaseUser,
    serviceStatus,
    workflows,
    advanceWorkflow,
    deleteWorkflow,
  } = useMediCard();

  const [patients, setPatients] = useState<PreviewPatient[]>([]);
  const [patientsLoaded, setPatientsLoaded] = useState(false);

  useEffect(() => {
    if (accountType === "patient" || !clinicalToken) {
      setPatients([]);
      setPatientsLoaded(false);
      return;
    }
    let active = true;
    fetch("/api/v1/hospital/patients", {
      headers: { Authorization: `Bearer ${clinicalToken}` },
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : { patients: [] }))
      .then((data: { patients?: PreviewPatient[] }) => {
        if (!active) return;
        setPatients(data.patients || []);
        setPatientsLoaded(true);
      })
      .catch(() => {
        if (active) setPatientsLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [accountType, clinicalToken]);

  const userName =
    accountUser?.displayName ||
    firebaseUser?.displayName ||
    (accountType === "hospital"
      ? userProfile?.facilityName || "Hospital"
      : accountType === "doctor"
      ? "Doctor"
      : "Friend");

  const openWorkflows = workflows.filter((w) => w.status !== "completed");

  // ==========================================================
  // PATIENT HOME — Calm, warm, high-contrast & senior-friendly
  // ==========================================================
  if (accountType === "patient") {
    const survey = userProfile?.healthSurvey;
    return (
      <div className="page-stack patient-home">
        <div className="welcome-row">
          <div>
            <p className="eyebrow">Patient Care</p>
            <h1>Hello, {userName.split(" ")[0]}</h1>
            <p className="muted patient-subtitle">
              Everything you need for your health, appointments, and emergency help—all in one simple place.
            </p>
          </div>
          <a href="tel:112" className="emergency-call-btn">
            <PhoneCall size={18} />
            <span>Emergency 112</span>
          </a>
        </div>

        {/* Personal Health Snapshot */}
        <div className="patient-health-snapshot">
          <div className="snapshot-item">
            <Droplets size={20} />
            <div>
              <small>Blood Group</small>
              <b>{survey?.bloodGroup || "Add now"}</b>
            </div>
          </div>
          <div className="snapshot-item">
            <AlertTriangle size={20} />
            <div>
              <small>Allergies</small>
              <b>{survey?.allergies || "None added"}</b>
            </div>
          </div>
          <div className="snapshot-item">
            <Pill size={20} />
            <div>
              <small>Daily Medicines</small>
              <b>{survey?.currentMedications || "None listed"}</b>
            </div>
          </div>
          <div className="snapshot-item">
            <PhoneCall size={20} />
            <div>
              <small>Emergency Contact</small>
              <b>
                {survey?.emergencyContactName
                  ? `${survey.emergencyContactName}${survey.emergencyContactPhone ? ` · ${survey.emergencyContactPhone}` : ""}`
                  : "Add in My Health"}
              </b>
            </div>
          </div>
        </div>

        {/* Big Easy Action Tiles */}
        <div className="patient-action-grid">
          <Link href="/assistant" className="patient-action-tile accent">
            <div className="patient-tile-icon">
              <Bot size={26} />
            </div>
            <div>
              <h3>Ask Health Assistant</h3>
              <p>Ask about symptoms, medicines, or how to prepare for your doctor visit in simple words.</p>
            </div>
            <ArrowUpRight size={20} />
          </Link>

          <Link href="/voice" className="patient-action-tile">
            <div className="patient-tile-icon">
              <Mic size={26} />
            </div>
            <div>
              <h3>Voice Translator</h3>
              <p>Speak in your language and let your doctor or nurse read and hear it clearly.</p>
            </div>
            <ArrowUpRight size={20} />
          </Link>

          <Link href="/travel-kit" className="patient-action-tile danger">
            <div className="patient-tile-icon">
              <ShieldAlert size={26} />
            </div>
            <div>
              <h3>Emergency Card (Offline)</h3>
              <p>Works without internet. Show your blood group, allergies, and helpful phrases to a doctor.</p>
            </div>
            <ArrowUpRight size={20} />
          </Link>

          <Link href="/care-network" className="patient-action-tile">
            <div className="patient-tile-icon">
              <MapPin size={26} />
            </div>
            <div>
              <h3>Find Nearby Hospitals</h3>
              <p>Locate trusted hospitals, clinics, and 24-hour pharmacies near you.</p>
            </div>
            <ArrowUpRight size={20} />
          </Link>

          <Link href="/scheduling" className="patient-action-tile">
            <div className="patient-tile-icon">
              <CalendarClock size={26} />
            </div>
            <div>
              <h3>Appointments</h3>
              <p>Keep track of upcoming checkups, reminders, and follow-up visits.</p>
            </div>
            <ArrowUpRight size={20} />
          </Link>

          <Link href="/profile" className="patient-action-tile">
            <div className="patient-tile-icon">
              <UserRound size={26} />
            </div>
            <div>
              <h3>Update My Health</h3>
              <p>Keep your allergies, daily medicines, and family emergency contact up to date.</p>
            </div>
            <ArrowUpRight size={20} />
          </Link>
        </div>

        <div className="notice-banner patient-safe-note">
          <HeartPulse size={20} />
          <p>
            <b>Need urgent help?</b> If you feel chest pain, trouble breathing, or sudden dizziness, please call{" "}
            <b>112</b> or <b>108</b> immediately or visit the nearest hospital.
          </p>
        </div>
      </div>
    );
  }

  // ==========================================================
  // HOSPITAL CENTER — Operations command center + Live Patients
  // ==========================================================
  if (accountType === "hospital") {
    return (
      <div className="page-stack hospital-home">
        <div className="welcome-row">
          <div>
            <p className="eyebrow">Hospital Center</p>
            <h1>{userProfile?.facilityName || userName}</h1>
            <p className="muted">
              {[userProfile?.facilityType, userProfile?.city, userProfile?.state]
                .filter(Boolean)
                .join(" · ") || "Facility operations, patient summaries, and care coordination"}
            </p>
          </div>
          <div className="hospital-verified-chip">
            <BadgeCheck size={17} />
            <span>{userProfile?.hospitalVerified ? "Verified Hospital" : "Active Facility"}</span>
          </div>
        </div>

        <div className="overview-grid">
          <article className="metric-card">
            <div className="metric-top">
              <span className="metric-label">Registered Patients</span>
              <div className="icon-tile green">
                <UsersRound size={18} />
              </div>
            </div>
            <div className="metric-value tabular-nums">
              {patientsLoaded ? patients.length : "—"}
            </div>
            <div className="metric-caption">Shared health summaries &amp; emergency contacts</div>
            <div className="metric-foot">
              <Link href="/patients" className="overview-card-link">
                Open Patients Directory <ArrowUpRight size={14} />
              </Link>
            </div>
          </article>

          <article className="metric-card">
            <div className="metric-top">
              <span className="metric-label">Bed Capacity</span>
              <div className="icon-tile">
                <BedDouble size={18} />
              </div>
            </div>
            <div className="metric-value tabular-nums">
              {userProfile?.bedCount ? `${userProfile.bedCount} beds` : "Not set"}
            </div>
            <div className="metric-caption">
              {userProfile?.icuBeds ? `${userProfile.icuBeds} ICU beds ready` : "Set ICU & ward counts in Facility Profile"}
            </div>
            <div className="metric-foot">
              <Link href="/profile" className="overview-card-link">
                Update Facility Info <ArrowUpRight size={14} />
              </Link>
            </div>
          </article>

          <article className="metric-card">
            <div className="metric-top">
              <span className="metric-label">Active Care Queue</span>
              <div className="icon-tile green">
                <ClipboardList size={18} />
              </div>
            </div>
            <div className="metric-value tabular-nums">{openWorkflows.length}</div>
            <div className="metric-caption">
              {serviceStatus === "operational" ? "Ready for patient check-in" : "Check connection status"}
            </div>
            <div className="metric-foot">
              <Link href="/clinical" className="overview-card-link">
                Open Records &amp; Check-in <ArrowUpRight size={14} />
              </Link>
            </div>
          </article>
        </div>

        <div className="workspace-grid">
          <article className="panel">
            <div className="panel-heading">
              <div className="icon-tile green">
                <UsersRound size={18} />
              </div>
              <div>
                <h3>Recent Patients</h3>
                <p>Patients registered on MediCard with their health summaries ready for your team.</p>
              </div>
              <Link href="/patients" className="text-button panel-head-link">
                View All
              </Link>
            </div>
            {patients.length === 0 ? (
              <div className="empty-state-box">
                <UsersRound size={18} />
                <p>No patient profiles shared yet. New patients will appear here automatically.</p>
              </div>
            ) : (
              <ul className="ws-list">
                {patients.slice(0, 5).map((patient) => (
                  <li key={patient.id} className="ws-item compact">
                    <div className="ws-item-head">
                      <b>{patient.displayName}</b>
                      <small>{patient.healthSurvey?.bloodGroup || "Blood group N/A"}</small>
                    </div>
                    <p>
                      {[
                        patient.healthSurvey?.ageGroup,
                        patient.city || patient.state,
                        patient.healthSurvey?.allergies
                          ? `Allergy: ${patient.healthSurvey.allergies}`
                          : "No known allergies",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </article>

          <article className="panel">
            <div className="panel-heading">
              <div className="icon-tile">
                <Building2 size={18} />
              </div>
              <div>
                <h3>Hospital Quick Actions</h3>
                <p>Common daily tools for reception, nurses, and duty managers.</p>
              </div>
            </div>
            <div className="hospital-quick-links">
              <Link href="/voice" className="module-card">
                <div className="icon-tile green">
                  <Mic size={17} />
                </div>
                <div>
                  <h3>Patient Voice Translator</h3>
                  <p>Communicate clearly in 22 Indian languages.</p>
                </div>
                <ArrowUpRight size={15} className="module-arrow" />
              </Link>
              <Link href="/assistant" className="module-card">
                <div className="icon-tile">
                  <Bot size={17} />
                </div>
                <div>
                  <h3>Medical &amp; Support Assistant</h3>
                  <p>Ask care questions, handle refunds, or raise support requests.</p>
                </div>
                <ArrowUpRight size={15} className="module-arrow" />
              </Link>
              <Link href="/profile" className="module-card">
                <div className="icon-tile">
                  <BadgeCheck size={17} />
                </div>
                <div>
                  <h3>Staff Invite Codes</h3>
                  <p>Issue verification codes for new hospital team members.</p>
                </div>
                <ArrowUpRight size={15} className="module-arrow" />
              </Link>
            </div>
          </article>
        </div>
      </div>
    );
  }

  // ==========================================================
  // DOCTOR DESK — Crisp clinical slate-navy workstation
  // ==========================================================
  return (
    <div className="page-stack doctor-home">
      <div className="welcome-row">
        <div>
          <p className="eyebrow">Doctor Desk</p>
          <h1>Dr. {userName.replace(/^Dr\.?\s+/i, "")}</h1>
          <p className="muted">
            {[
              userProfile?.specialization,
              userProfile?.facilityName,
              userProfile?.shiftHours,
            ]
              .filter(Boolean)
              .join(" · ") || "Patient summaries, visit scheduling, and multilingual consultation tools"}
          </p>
        </div>
        <Link href="/patients" className="primary-button">
          <UsersRound size={16} /> View Patients
        </Link>
      </div>

      <div className="overview-grid">
        <article className="metric-card">
          <div className="metric-top">
            <span className="metric-label">Patient Directory</span>
            <div className="icon-tile">
              <UsersRound size={18} />
            </div>
          </div>
          <div className="metric-value tabular-nums">
            {patientsLoaded ? patients.length : "—"}
          </div>
          <div className="metric-caption">Health summaries, allergies, and medications</div>
          <div className="metric-foot">
            <Link href="/patients" className="overview-card-link">
              Review Patients <ArrowUpRight size={14} />
            </Link>
          </div>
        </article>

        <article className="metric-card">
          <div className="metric-top">
            <span className="metric-label">Open Care Notes</span>
            <div className="icon-tile green">
              <Stethoscope size={18} />
            </div>
          </div>
          <div className="metric-value tabular-nums">{openWorkflows.length}</div>
          <div className="metric-caption">Follow-up items awaiting completion</div>
          <div className="metric-foot">
            <Link href="/clinical" className="overview-card-link">
              Open Medical Records <ArrowUpRight size={14} />
            </Link>
          </div>
        </article>

        <article className="metric-card">
          <div className="metric-top">
            <span className="metric-label">Patient Communication</span>
            <div className="icon-tile violet">
              <Mic size={18} />
            </div>
          </div>
          <div className="metric-value">22 Languages</div>
          <div className="metric-caption">Speak and translate live during consultations</div>
          <div className="metric-foot">
            <Link href="/voice" className="overview-card-link">
              Open Voice Translator <ArrowUpRight size={14} />
            </Link>
          </div>
        </article>
      </div>

      <div className="workspace-grid">
        <article className="panel">
          <div className="panel-heading">
            <div className="icon-tile">
              <UsersRound size={18} />
            </div>
            <div>
              <h3>Patients Ready for Review</h3>
              <p>Quick access to allergies, blood groups, and current medications.</p>
            </div>
          </div>
          {patients.length === 0 ? (
            <div className="empty-state-box">
              <UsersRound size={18} />
              <p>Patients who complete their health survey will appear here.</p>
            </div>
          ) : (
            <ul className="ws-list">
              {patients.slice(0, 5).map((patient) => (
                <li key={patient.id} className="ws-item compact">
                  <div className="ws-item-head">
                    <b>{patient.displayName}</b>
                    <small>{patient.healthSurvey?.bloodGroup || "—"}</small>
                  </div>
                  <p>
                    {patient.healthSurvey?.conditions?.length
                      ? patient.healthSurvey.conditions.join(", ")
                      : "No chronic conditions listed"}
                    {patient.healthSurvey?.allergies ? ` · Allergy: ${patient.healthSurvey.allergies}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </article>

        <article className="panel">
          <div className="panel-heading">
            <div className="icon-tile green">
              <ClipboardList size={18} />
            </div>
            <div>
              <h3>Active Follow-Ups</h3>
              <p>Keep care handoffs and patient checkups moving smoothly.</p>
            </div>
          </div>
          {workflows.length === 0 ? (
            <div className="empty-state-box">
              <Stethoscope size={18} />
              <p>No active follow-ups yet. Add one from Medical Records or Appointments.</p>
            </div>
          ) : (
            <ul className="ws-list">
              {workflows.slice(0, 5).map((wf) => (
                <li key={wf.id} className="ws-item compact">
                  <div className="ws-item-head">
                    <b>{wf.title}</b>
                    <small>
                      {wf.priority} · {wf.status.replace("_", " ")}
                    </small>
                  </div>
                  <div className="ws-item-actions">
                    {wf.status !== "completed" && (
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => void advanceWorkflow(wf)}
                      >
                        <CheckCircle2 size={13} />
                        {wf.status === "open" ? "Start" : "Complete"}
                      </button>
                    )}
                    <button
                      type="button"
                      className="text-button danger-text"
                      onClick={() => void deleteWorkflow(wf.id)}
                    >
                      <Trash2 size={13} /> Remove
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </article>
      </div>
    </div>
  );
}
