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
  Flame,
  Footprints,
  HeartPulse,
  MapPin,
  Moon,
  PhoneCall,
  Pill,
  Plus,
  QrCode,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  Trash2,
  Trophy,
  UserRound,
  UsersRound,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useMediCard } from "@/components/MediCardProvider";
import type { PatientHealthSurvey } from "@/lib/api";
import {
  computeGoalScore,
  type FitnessSnapshot,
  getFitnessSnapshot,
  getShortDayLabel,
  updateTodayFitness,
} from "@/lib/fitnessStore";
import { getTranslations } from "@/lib/i18n/translations";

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
    preferredLanguage,
    advanceWorkflow,
    deleteWorkflow,
  } = useMediCard();

  const t = getTranslations(preferredLanguage);
  const userKey = firebaseUser?.uid || accountUser?.username || "guest";

  const [patients, setPatients] = useState<PreviewPatient[]>([]);
  const [patientsLoaded, setPatientsLoaded] = useState(false);
  const [fitness, setFitness] = useState<FitnessSnapshot | null>(null);

  useEffect(() => {
    setFitness(getFitnessSnapshot(userKey));
  }, [userKey]);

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

  const weeklyChartData = useMemo(() => {
    if (!fitness) return [];
    return fitness.history.map((day) => ({
      day: getShortDayLabel(day.date),
      steps: day.steps,
      water: day.waterGlasses,
      sleep: day.sleepHours,
      score: computeGoalScore(day),
    }));
  }, [fitness]);

  const bloodGroupChartData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of patients) {
      const bg = p.healthSurvey?.bloodGroup || "Unknown";
      counts.set(bg, (counts.get(bg) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([group, count]) => ({ group, count }))
      .sort((a, b) => b.count - a.count);
  }, [patients]);

  const readinessStats = useMemo(() => {
    const total = patients.length;
    if (total === 0) return { bloodPct: 0, allergyPct: 0, contactPct: 0 };
    const withBlood = patients.filter(
      (p) => p.healthSurvey?.bloodGroup && p.healthSurvey.bloodGroup !== "Unknown"
    ).length;
    const withAllergy = patients.filter((p) => Boolean(p.healthSurvey?.allergies?.trim())).length;
    const withContact = patients.filter((p) =>
      Boolean(p.healthSurvey?.emergencyContactPhone?.trim())
    ).length;
    return {
      bloodPct: Math.round((withBlood / total) * 100),
      allergyPct: Math.round((withAllergy / total) * 100),
      contactPct: Math.round((withContact / total) * 100),
    };
  }, [patients]);

  function addSteps(amount: number) {
    if (!fitness) return;
    setFitness(
      updateTodayFitness(userKey, {
        steps: Math.min(50000, fitness.today.steps + amount),
        activeMinutes: Math.min(300, fitness.today.activeMinutes + 10),
      })
    );
  }

  function addWater() {
    if (!fitness) return;
    setFitness(
      updateTodayFitness(userKey, {
        waterGlasses: Math.min(20, fitness.today.waterGlasses + 1),
      })
    );
  }

  function cycleSleep() {
    if (!fitness) return;
    const next = fitness.today.sleepHours >= 10 ? 4 : fitness.today.sleepHours + 1;
    setFitness(updateTodayFitness(userKey, { sleepHours: next }));
  }

  function toggleMedicine() {
    if (!fitness) return;
    setFitness(
      updateTodayFitness(userKey, { medicineTaken: !fitness.today.medicineTaken })
    );
  }

  function checkInToday() {
    setFitness(updateTodayFitness(userKey, { checkedIn: true }));
  }

  // ==========================================================
  // PATIENT HOME — Analytics, Daily Streak, QR Card & Easy Actions
  // ==========================================================
  if (accountType === "patient") {
    const survey = userProfile?.healthSurvey;
    const needsHealthDetails =
      !survey?.bloodGroup ||
      survey.bloodGroup === "Unknown" ||
      !survey?.emergencyContactPhone;

    return (
      <div className="page-stack patient-home">
        <div className="welcome-row">
          <div>
            <p className="eyebrow">{t.overview.eyebrow || "Patient Care"}</p>
            <h1>Hello, {userName.split(" ")[0]}</h1>
            <p className="muted patient-subtitle">
              Track your daily wellness streak, keep your hospital QR card ready, and speak in any Indian language.
            </p>
          </div>
          <div className="home-cta-pair">
            <Link href="/health-card" className="primary-button">
              <QrCode size={17} /> Show QR Card
            </Link>
            <a href="tel:112" className="emergency-call-btn">
              <PhoneCall size={17} />
              <span>112</span>
            </a>
          </div>
        </div>

        {needsHealthDetails && (
          <div className="health-complete-banner">
            <div className="health-complete-text">
              <HeartPulse size={20} />
              <div>
                <b>Finish your Hospital Health Card</b>
                <p>Add your blood group and emergency contact so doctors can help you faster.</p>
              </div>
            </div>
            <Link href="/profile" className="primary-button">
              Complete Now
            </Link>
          </div>
        )}

        {/* DAILY FITNESS & WELLNESS STREAK */}
        <section className="panel streak-hero-card">
          <div className="streak-top-row">
            <div className="streak-badge-block">
              <div className="streak-flame-tile">
                <Flame size={26} />
              </div>
              <div>
                <span className="eyebrow">Daily Wellness Streak</span>
                <div className="streak-number-row">
                  <strong className="tabular-nums">
                    {fitness?.currentStreak ?? 0} Day{fitness?.currentStreak === 1 ? "" : "s"}
                  </strong>
                  <span className="streak-best-label">
                    <Trophy size={13} /> Best: {fitness?.bestStreak ?? 0}
                  </span>
                </div>
              </div>
            </div>

            <div className="streak-score-block">
              <small>Today’s Goal</small>
              <strong className="tabular-nums">{fitness?.goalScorePct ?? 0}%</strong>
              <button
                type="button"
                className={`streak-checkin-btn ${fitness?.today.checkedIn ? "done" : ""}`}
                onClick={checkInToday}
              >
                <CheckCircle2 size={15} />
                {fitness?.today.checkedIn ? "Checked In" : "Check In Today"}
              </button>
            </div>
          </div>

          <div className="streak-days-strip" aria-label="7-day wellness streak">
            {(fitness?.history || []).map((day) => (
              <div
                key={day.date}
                className={`streak-day-dot ${day.checkedIn ? "active" : ""}`}
                title={`${day.date}: ${day.steps} steps, ${day.waterGlasses} glasses water`}
              >
                <span>{getShortDayLabel(day.date)}</span>
                <div className="dot-circle">
                  {day.checkedIn ? <Flame size={13} /> : <span />}
                </div>
              </div>
            ))}
          </div>

          <div className="streak-quick-controls">
            <button type="button" className="quick-stat-btn" onClick={() => addSteps(1000)}>
              <Footprints size={18} />
              <div>
                <small>Steps</small>
                <b className="tabular-nums">{(fitness?.today.steps ?? 0).toLocaleString()}</b>
              </div>
              <Plus size={14} className="qs-plus" />
            </button>

            <button type="button" className="quick-stat-btn" onClick={addWater}>
              <Droplets size={18} />
              <div>
                <small>Water</small>
                <b className="tabular-nums">{fitness?.today.waterGlasses ?? 0} / 8 cups</b>
              </div>
              <Plus size={14} className="qs-plus" />
            </button>

            <button type="button" className="quick-stat-btn" onClick={cycleSleep}>
              <Moon size={18} />
              <div>
                <small>Sleep</small>
                <b className="tabular-nums">{fitness?.today.sleepHours ?? 0} hrs</b>
              </div>
              <Plus size={14} className="qs-plus" />
            </button>

            <button
              type="button"
              className={`quick-stat-btn ${fitness?.today.medicineTaken ? "checked" : ""}`}
              onClick={toggleMedicine}
            >
              <Pill size={18} />
              <div>
                <small>Medicines</small>
                <b>{fitness?.today.medicineTaken ? "Taken today" : "Tap when taken"}</b>
              </div>
              <CheckCircle2 size={15} className="qs-plus" />
            </button>
          </div>
        </section>

        {/* ANALYTICS CHARTS */}
        <section className="home-charts-grid">
          <article className="panel chart-card">
            <div className="chart-head">
              <div>
                <h3>Weekly Steps</h3>
                <p className="muted">Saved offline on your device</p>
              </div>
              <span className="chart-kpi tabular-nums">
                {weeklyChartData.reduce((s, d) => s + d.steps, 0).toLocaleString()}
              </span>
            </div>
            <div className="chart-wrap">
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={weeklyChartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid stroke="rgba(148,163,184,0.12)" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="day" stroke="#94a3b8" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      background: "#0c1320",
                      border: "1px solid rgba(56,189,248,0.35)",
                      borderRadius: 10,
                      color: "#f8fafc",
                    }}
                  />
                  <Bar dataKey="steps" name="Steps" fill="#38bdf8" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </article>

          <article className="panel chart-card">
            <div className="chart-head">
              <div>
                <h3>Daily Wellness Score</h3>
                <p className="muted">Steps, water, sleep &amp; medicines</p>
              </div>
              <span className="chart-kpi tabular-nums">{fitness?.goalScorePct ?? 0}%</span>
            </div>
            <div className="chart-wrap">
              <ResponsiveContainer width="100%" height={200}>
                <AreaChart data={weeklyChartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="scoreFillBlue" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0ea5e9" stopOpacity={0.45} />
                      <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(148,163,184,0.12)" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="day" stroke="#94a3b8" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      background: "#0c1320",
                      border: "1px solid rgba(56,189,248,0.35)",
                      borderRadius: 10,
                      color: "#f8fafc",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="score"
                    name="Score %"
                    stroke="#38bdf8"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#scoreFillBlue)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </article>
        </section>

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
                  ? `${survey.emergencyContactName}${
                      survey.emergencyContactPhone ? ` · ${survey.emergencyContactPhone}` : ""
                    }`
                  : "Add in My Health"}
              </b>
            </div>
          </div>
        </div>

        {/* Big Easy Action Tiles */}
        <div className="patient-action-grid">
          <Link href="/assistant" className="patient-action-tile accent">
            <div className="patient-tile-icon">
              <Sparkles size={24} />
            </div>
            <div>
              <h3>Voice &amp; Assistant</h3>
              <p>Talk hands-free to ask health questions, translate in 22 languages, or open any page.</p>
            </div>
            <ArrowUpRight size={20} />
          </Link>

          <Link href="/health-card" className="patient-action-tile">
            <div className="patient-tile-icon">
              <QrCode size={24} />
            </div>
            <div>
              <h3>Hospital QR Health Card</h3>
              <p>Flip your digital wallet card so any hospital camera scans your details offline.</p>
            </div>
            <ArrowUpRight size={20} />
          </Link>

          <Link href="/travel-kit" className="patient-action-tile danger">
            <div className="patient-tile-icon">
              <ShieldAlert size={24} />
            </div>
            <div>
              <h3>Emergency Card (Offline)</h3>
              <p>Works without internet. Show your blood group, allergies, and helpful phrases to a doctor.</p>
            </div>
            <ArrowUpRight size={20} />
          </Link>

          <Link href="/care-network" className="patient-action-tile">
            <div className="patient-tile-icon">
              <MapPin size={24} />
            </div>
            <div>
              <h3>Find Nearby Hospitals</h3>
              <p>Locate trusted hospitals, clinics, and 24-hour pharmacies near you.</p>
            </div>
            <ArrowUpRight size={20} />
          </Link>

          <Link href="/scheduling" className="patient-action-tile">
            <div className="patient-tile-icon">
              <CalendarClock size={24} />
            </div>
            <div>
              <h3>Appointments</h3>
              <p>Keep track of upcoming checkups, reminders, and follow-up visits.</p>
            </div>
            <ArrowUpRight size={20} />
          </Link>

          <Link href="/profile" className="patient-action-tile">
            <div className="patient-tile-icon">
              <UserRound size={24} />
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
  // HOSPITAL CENTER — Live Patients & Blood Group Analytics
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
              <div className="icon-tile">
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
              <div className="icon-tile">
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

        {/* Staff Analytics Row */}
        <section className="home-charts-grid">
          <article className="panel chart-card">
            <div className="chart-head">
              <div>
                <h3>Blood Group Distribution</h3>
                <p className="muted">Computed live from shared patient profiles</p>
              </div>
              <span className="chart-kpi tabular-nums">{patients.length}</span>
            </div>
            {bloodGroupChartData.length === 0 ? (
              <div className="empty-state-box" style={{ minHeight: 160 }}>
                <Droplets size={18} />
                <p>Blood group breakdown appears once patients share their health survey.</p>
              </div>
            ) : (
              <div className="chart-wrap">
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={bloodGroupChartData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                    <CartesianGrid stroke="rgba(148,163,184,0.12)" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="group" stroke="#94a3b8" fontSize={12} tickLine={false} axisLine={false} />
                    <YAxis allowDecimals={false} stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip
                      contentStyle={{
                        background: "#0c1320",
                        border: "1px solid rgba(56,189,248,0.35)",
                        borderRadius: 10,
                        color: "#f8fafc",
                      }}
                    />
                    <Bar dataKey="count" name="Patients" fill="#38bdf8" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </article>

          <article className="panel chart-card">
            <div className="chart-head">
              <div>
                <h3>Patient Profile Readiness</h3>
                <p className="muted">Percent of patients with key emergency details ready</p>
              </div>
            </div>
            <div className="readiness-bars">
              <div className="readiness-row">
                <div>
                  <span>Blood group on file</span>
                  <strong className="tabular-nums">{readinessStats.bloodPct}%</strong>
                </div>
                <div className="readiness-track">
                  <div className="readiness-fill" style={{ width: `${readinessStats.bloodPct}%` }} />
                </div>
              </div>
              <div className="readiness-row">
                <div>
                  <span>Allergies recorded</span>
                  <strong className="tabular-nums">{readinessStats.allergyPct}%</strong>
                </div>
                <div className="readiness-track">
                  <div className="readiness-fill" style={{ width: `${readinessStats.allergyPct}%` }} />
                </div>
              </div>
              <div className="readiness-row">
                <div>
                  <span>Emergency phone listed</span>
                  <strong className="tabular-nums">{readinessStats.contactPct}%</strong>
                </div>
                <div className="readiness-track">
                  <div className="readiness-fill" style={{ width: `${readinessStats.contactPct}%` }} />
                </div>
              </div>
            </div>
          </article>
        </section>

        <div className="workspace-grid">
          <article className="panel">
            <div className="panel-heading">
              <div className="icon-tile">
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
              <Link href="/assistant" className="module-card">
                <div className="icon-tile">
                  <Bot size={17} />
                </div>
                <div>
                  <h3>Voice &amp; Medical Assistant</h3>
                  <p>Translate live across 22 Indian languages and assist patients hands-free.</p>
                </div>
                <ArrowUpRight size={15} className="module-arrow" />
              </Link>
              <Link href="/health-card" className="module-card">
                <div className="icon-tile">
                  <QrCode size={17} />
                </div>
                <div>
                  <h3>Digital QR Health Card</h3>
                  <p>Preview how patients share scannable emergency cards at check-in.</p>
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
  // DOCTOR DESK — Analytics & Crisp Clinical Workstation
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
            <div className="icon-tile">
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
            <div className="icon-tile">
              <Sparkles size={18} />
            </div>
          </div>
          <div className="metric-value">22 Languages</div>
          <div className="metric-caption">Speak and translate live during consultations</div>
          <div className="metric-foot">
            <Link href="/assistant" className="overview-card-link">
              Open Voice &amp; Assistant <ArrowUpRight size={14} />
            </Link>
          </div>
        </article>
      </div>

      <section className="home-charts-grid">
        <article className="panel chart-card">
          <div className="chart-head">
            <div>
              <h3>Patient Blood Groups</h3>
              <p className="muted">Quick summary across registered patients</p>
            </div>
          </div>
          {bloodGroupChartData.length === 0 ? (
            <div className="empty-state-box" style={{ minHeight: 160 }}>
              <Droplets size={18} />
              <p>Charts update automatically as patients complete their survey.</p>
            </div>
          ) : (
            <div className="chart-wrap">
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={bloodGroupChartData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                  <CartesianGrid stroke="rgba(148,163,184,0.12)" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="group" stroke="#94a3b8" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis allowDecimals={false} stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      background: "#0c1320",
                      border: "1px solid rgba(56,189,248,0.35)",
                      borderRadius: 10,
                      color: "#f8fafc",
                    }}
                  />
                  <Bar dataKey="count" name="Patients" fill="#38bdf8" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </article>

        <article className="panel chart-card">
          <div className="chart-head">
            <div>
              <h3>Survey Readiness</h3>
              <p className="muted">Emergency details shared by patients</p>
            </div>
          </div>
          <div className="readiness-bars">
            <div className="readiness-row">
              <div>
                <span>Blood group ready</span>
                <strong className="tabular-nums">{readinessStats.bloodPct}%</strong>
              </div>
              <div className="readiness-track">
                <div className="readiness-fill" style={{ width: `${readinessStats.bloodPct}%` }} />
              </div>
            </div>
            <div className="readiness-row">
              <div>
                <span>Allergies recorded</span>
                <strong className="tabular-nums">{readinessStats.allergyPct}%</strong>
              </div>
              <div className="readiness-track">
                <div className="readiness-fill" style={{ width: `${readinessStats.allergyPct}%` }} />
              </div>
            </div>
            <div className="readiness-row">
              <div>
                <span>Emergency contact ready</span>
                <strong className="tabular-nums">{readinessStats.contactPct}%</strong>
              </div>
              <div className="readiness-track">
                <div className="readiness-fill" style={{ width: `${readinessStats.contactPct}%` }} />
              </div>
            </div>
          </div>
        </article>
      </section>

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
            <div className="icon-tile">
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
