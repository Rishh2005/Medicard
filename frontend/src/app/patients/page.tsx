"use client";

import {
  AlertTriangle,
  CalendarClock,
  Droplets,
  HeartPulse,
  Lock,
  MapPin,
  Phone,
  Pill,
  Search,
  UserRound,
  UsersRound,
  X,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useMediCard } from "@/components/MediCardProvider";
import type { PatientHealthSurvey } from "@/lib/api";

interface CareTeamPatient {
  id: string;
  username: string;
  displayName: string;
  createdAt: string;
  updatedAt: string;
  phone?: string;
  emergencyPhone?: string;
  city?: string;
  state?: string;
  country?: string;
  preferredLanguage?: string;
  languagesSpoken?: string[];
  onboardingCompleted?: boolean;
  healthSurvey?: PatientHealthSurvey;
}

const BLOOD_GROUPS = ["ALL", "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

export default function PatientsDirectoryPage() {
  const { accountType, clinicalToken } = useMediCard();

  const [patients, setPatients] = useState<CareTeamPatient[]>([]);
  const [search, setSearch] = useState("");
  const [bloodGroup, setBloodGroup] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedPatient, setSelectedPatient] = useState<CareTeamPatient | null>(null);

  const fetchPatients = useCallback(
    async (query: string, bg: string) => {
      if (accountType === "patient") {
        setLoading(false);
        return;
      }
      if (!clinicalToken) {
        setLoading(false);
        setPatients([]);
        return;
      }
      setLoading(true);
      setError("");
      try {
        const params = new URLSearchParams();
        if (query.trim()) params.set("q", query.trim());
        if (bg !== "ALL") params.set("bloodGroup", bg);
        const res = await fetch(`/api/v1/hospital/patients?${params.toString()}`, {
          headers: { Authorization: `Bearer ${clinicalToken}` },
          cache: "no-store",
        });
        const data = (await res.json()) as { patients?: CareTeamPatient[]; error?: string };
        if (!res.ok) {
          throw new Error(data.error || "Could not load registered patients.");
        }
        setPatients(data.patients || []);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load patient directory.");
      } finally {
        setLoading(false);
      }
    },
    [accountType, clinicalToken]
  );

  useEffect(() => {
    void fetchPatients(search, bloodGroup);
  }, [fetchPatients, bloodGroup]); // eslint-disable-line react-hooks/exhaustive-deps

  if (accountType === "patient") {
    return (
      <div className="page-stack">
        <div className="panel patient-locked-card">
          <div className="icon-tile">
            <Lock size={20} />
          </div>
          <h2>For Verified Hospitals &amp; Doctors Only</h2>
          <p className="muted">
            To protect everyone&apos;s privacy, patients can only view their own health profile and emergency card.
          </p>
          <div className="inline-actions">
            <Link href="/profile" className="primary-button">
              Open My Health Profile
            </Link>
            <Link href="/travel-kit" className="secondary-button">
              Open Emergency Card
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="page-stack">
      <div className="welcome-row">
        <div>
          <p className="eyebrow">
            {accountType === "hospital" ? "Hospital Operations" : "Doctor Desk"} · Patient Care
          </p>
          <h1>Registered Patients</h1>
          <p className="muted">
            View basic health details, allergies, medications, and emergency contacts shared by patients.
          </p>
        </div>
        <div className="patients-count-box">
          <UsersRound size={18} />
          <span>{patients.length} patient{patients.length === 1 ? "" : "s"}</span>
        </div>
      </div>

      <div className="panel patients-toolbar">
        <form
          className="patients-search-form"
          onSubmit={(e) => {
            e.preventDefault();
            void fetchPatients(search, bloodGroup);
          }}
        >
          <div className="patients-search-input-wrap">
            <Search size={17} aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, city, allergy, or health condition…"
              aria-label="Search patients"
            />
          </div>
          <button type="submit" className="primary-button">
            Search
          </button>
        </form>

        <div className="patients-bg-filter" role="group" aria-label="Filter by blood group">
          {BLOOD_GROUPS.map((bg) => (
            <button
              key={bg}
              type="button"
              className={`filter-chip ${bloodGroup === bg ? "active" : ""}`}
              onClick={() => setBloodGroup(bg)}
            >
              {bg}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="error-banner" role="alert">
          {error}
        </div>
      )}

      {!clinicalToken && !loading && (
        <div className="panel empty-state-box">
          <UserRound size={20} />
          <p>Sign in with your verified hospital or doctor email account to view the patient directory.</p>
        </div>
      )}

      {loading ? (
        <div className="panel empty-state-box">
          <HeartPulse size={20} />
          <p>Loading registered patients…</p>
        </div>
      ) : patients.length === 0 ? (
        <div className="panel empty-state-box">
          <UsersRound size={22} />
          <div>
            <b>No matching patients found</b>
            <p className="muted">
              Patients who sign up and complete their basic health survey will appear here automatically.
            </p>
          </div>
        </div>
      ) : (
        <div className="patients-card-grid">
          {patients.map((patient) => {
            const s = patient.healthSurvey;
            const hasAllergy = Boolean(s?.allergies && s.allergies.toLowerCase() !== "none");
            return (
              <article key={patient.id} className="panel patient-summary-card">
                <div className="patient-card-head">
                  <div>
                    <h3>{patient.displayName}</h3>
                    <p className="muted">
                      {[s?.ageGroup, s?.gender, patient.city || patient.state]
                        .filter(Boolean)
                        .join(" · ") || patient.username}
                    </p>
                  </div>
                  <div className="blood-group-badge">
                    <Droplets size={13} />
                    <span>{s?.bloodGroup || "—"}</span>
                  </div>
                </div>

                {hasAllergy && (
                  <div className="patient-allergy-alert">
                    <AlertTriangle size={14} />
                    <span>Allergy: {s?.allergies}</span>
                  </div>
                )}

                <div className="patient-card-details">
                  <div>
                    <small>Conditions</small>
                    <span>
                      {s?.conditions && s.conditions.length > 0
                        ? s.conditions.join(", ")
                        : "None listed"}
                    </span>
                  </div>
                  <div>
                    <small>Daily Medicines</small>
                    <span>{s?.currentMedications || "None listed"}</span>
                  </div>
                  <div>
                    <small>Emergency Contact</small>
                    <span>
                      {s?.emergencyContactName
                        ? `${s.emergencyContactName}${s.emergencyContactPhone ? ` (${s.emergencyContactPhone})` : ""}`
                        : patient.emergencyPhone || "Not provided"}
                    </span>
                  </div>
                </div>

                <div className="patient-card-actions">
                  <button
                    type="button"
                    className="primary-button"
                    onClick={() => setSelectedPatient(patient)}
                  >
                    View Full Summary
                  </button>
                  <Link href="/scheduling" className="secondary-button">
                    <CalendarClock size={14} /> Schedule
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {selectedPatient && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Health summary for ${selectedPatient.displayName}`}
          onClick={() => setSelectedPatient(null)}
        >
          <div className="modal-card patient-detail-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <p className="eyebrow">Patient Health Summary</p>
                <h2>{selectedPatient.displayName}</h2>
                <p className="muted">{selectedPatient.username}</p>
              </div>
              <button
                type="button"
                className="text-button"
                onClick={() => setSelectedPatient(null)}
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>

            <div className="patient-detail-grid">
              <div className="detail-box">
                <Droplets size={15} />
                <div>
                  <small>Blood Group</small>
                  <b>{selectedPatient.healthSurvey?.bloodGroup || "Not specified"}</b>
                </div>
              </div>
              <div className="detail-box">
                <UserRound size={15} />
                <div>
                  <small>Age Group &amp; Gender</small>
                  <b>
                    {[
                      selectedPatient.healthSurvey?.ageGroup,
                      selectedPatient.healthSurvey?.gender,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "Not specified"}
                  </b>
                </div>
              </div>
              <div className="detail-box">
                <MapPin size={15} />
                <div>
                  <small>Location</small>
                  <b>
                    {[selectedPatient.city, selectedPatient.state, selectedPatient.country]
                      .filter(Boolean)
                      .join(", ") || "Not specified"}
                  </b>
                </div>
              </div>
              <div className="detail-box">
                <Phone size={15} />
                <div>
                  <small>Phone</small>
                  <b>{selectedPatient.phone || "Not specified"}</b>
                </div>
              </div>
              <div className="detail-box full-span">
                <AlertTriangle size={15} />
                <div>
                  <small>Allergies</small>
                  <b>{selectedPatient.healthSurvey?.allergies || "None reported"}</b>
                </div>
              </div>
              <div className="detail-box full-span">
                <HeartPulse size={15} />
                <div>
                  <small>Existing Health Conditions</small>
                  <b>
                    {selectedPatient.healthSurvey?.conditions?.length
                      ? selectedPatient.healthSurvey.conditions.join(", ")
                      : "None reported"}
                  </b>
                </div>
              </div>
              <div className="detail-box full-span">
                <Pill size={15} />
                <div>
                  <small>Current Medications</small>
                  <b>{selectedPatient.healthSurvey?.currentMedications || "None reported"}</b>
                </div>
              </div>
              <div className="detail-box full-span">
                <Phone size={15} />
                <div>
                  <small>Emergency Contact</small>
                  <b>
                    {selectedPatient.healthSurvey?.emergencyContactName
                      ? `${selectedPatient.healthSurvey.emergencyContactName} — ${selectedPatient.healthSurvey.emergencyContactPhone || "No phone"}`
                      : selectedPatient.emergencyPhone || "Not provided"}
                  </b>
                </div>
              </div>
            </div>

            <div className="modal-actions">
              <Link href="/voice" className="secondary-button">
                Open Voice Translator
              </Link>
              <Link href="/scheduling" className="primary-button">
                Book Follow-Up Visit
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
