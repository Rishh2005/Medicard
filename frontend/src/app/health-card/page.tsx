"use client";

import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  Maximize2,
  Minimize2,
  PhoneCall,
  Pill,
  Printer,
  QrCode,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useMemo, useState } from "react";
import { useMediCard } from "@/components/MediCardProvider";
import type { UserProfileFields } from "@/lib/api";

interface CachedCardProfile extends UserProfileFields {
  displayName?: string;
}

export default function HealthCardPage() {
  const { firebaseUser, accountUser, userProfile, preferredLanguage, isOnline } = useMediCard();
  const [fullScreen, setFullScreen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [cachedProfile, setCachedProfile] = useState<CachedCardProfile | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("medicard:profile:snapshot");
      if (raw) {
        setCachedProfile(JSON.parse(raw) as CachedCardProfile);
      }
    } catch {
      // Ignore storage errors
    }
  }, [userProfile]);

  const effectiveProfile: CachedCardProfile | null = userProfile ?? cachedProfile;
  const survey = effectiveProfile?.healthSurvey;

  const fullName =
    accountUser?.displayName ||
    firebaseUser?.displayName ||
    effectiveProfile?.displayName ||
    firebaseUser?.email?.split("@")[0] ||
    "MediCard Holder";

  const cardId = useMemo(() => {
    const seed = firebaseUser?.uid || accountUser?.username || fullName;
    let hash = 0;
    for (let i = 0; i < seed.length; i += 1) {
      hash = (hash * 31 + seed.charCodeAt(i)) % 900000;
    }
    return `MC-${String(100000 + Math.abs(hash))}`;
  }, [firebaseUser?.uid, accountUser?.username, fullName]);

  const initials =
    fullName
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || "")
      .join("") || "MC";

  const emergencyPhoneText = survey?.emergencyContactName
    ? `${survey.emergencyContactName}${
        survey.emergencyContactPhone ? ` · ${survey.emergencyContactPhone}` : ""
      }`
    : effectiveProfile?.emergencyPhone || effectiveProfile?.phone || "Add in My Profile";

  // Plain-text format so any hospital phone camera or QR scanner can read it offline without an app
  const qrPayload = useMemo(() => {
    const lines = [
      "MEDICARD DIGITAL HEALTH CARD",
      `ID: ${cardId}`,
      `Name: ${fullName}`,
      `Blood Group: ${survey?.bloodGroup || "Not specified"}`,
      `Age Group: ${survey?.ageGroup || "Not specified"}`,
      `Gender: ${survey?.gender || "Not specified"}`,
      `Allergies: ${survey?.allergies || "None listed"}`,
      `Conditions: ${survey?.conditions?.length ? survey.conditions.join(", ") : "None listed"}`,
      `Daily Medicines: ${survey?.currentMedications || "None listed"}`,
      `Emergency Contact: ${survey?.emergencyContactName || "Not listed"}`,
      `Emergency Phone: ${survey?.emergencyContactPhone || effectiveProfile?.emergencyPhone || effectiveProfile?.phone || "Not listed"}`,
      `City/State: ${[effectiveProfile?.city, effectiveProfile?.state].filter(Boolean).join(", ") || "India"}`,
      `Language: ${preferredLanguage.toUpperCase()}`,
    ];
    return lines.join("\n");
  }, [cardId, fullName, survey, effectiveProfile, preferredLanguage]);

  async function handleCopyDetails() {
    try {
      await navigator.clipboard.writeText(qrPayload);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Ignore clipboard failures
    }
  }

  return (
    <div className={`page-stack health-card-page ${fullScreen ? "is-fullscreen" : ""}`}>
      {!fullScreen ? (
        <>
          <div className="welcome-row no-print">
            <div>
              <p className="eyebrow">Digital Health Card</p>
              <h1>Show Your QR Card at Any Hospital</h1>
              <p className="muted">
                Your emergency card and hospital QR code are both visible below and work even without internet.
              </p>
            </div>
            <div className="card-page-actions">
              <Link href="/profile" className="secondary-button">
                <UserRound size={15} /> Edit My Info
              </Link>
              <button
                type="button"
                className="secondary-button"
                onClick={() => void handleCopyDetails()}
              >
                {copied ? <Check size={15} /> : <Copy size={15} />}
                {copied ? "Copied Info" : "Copy Details"}
              </button>
              <button
                type="button"
                className="secondary-button"
                onClick={() => window.print()}
              >
                <Printer size={15} /> Print / Save PDF
              </button>
              <button
                type="button"
                className="primary-button"
                onClick={() => setFullScreen(true)}
              >
                <Maximize2 size={15} /> Full Screen QR
              </button>
            </div>
          </div>

          <section className="health-card-dual-grid" aria-label="Digital health card and QR code">
            {/* FRONT CARD SUMMARY */}
            <article className="health-card-face health-card-front">
              <div className="hc-top-row">
                <div className="hc-brand">
                  <span className="hc-logo-mark" aria-hidden="true">
                    <ShieldCheck size={18} />
                  </span>
                  <div>
                    <strong>MediCard</strong>
                    <small>{isOnline ? "Verified · Ready Offline" : "Offline Ready"}</small>
                  </div>
                </div>
                <div className="hc-blood-badge">
                  <small>BLOOD</small>
                  <strong>{survey?.bloodGroup || "—"}</strong>
                </div>
              </div>

              <div className="hc-holder-row">
                <div className="hc-avatar">{initials}</div>
                <div className="hc-holder-meta">
                  <h2>{fullName}</h2>
                  <span className="hc-id tabular-nums">{cardId}</span>
                  {(effectiveProfile?.city || effectiveProfile?.state) && (
                    <small>
                      {[effectiveProfile.city, effectiveProfile.state].filter(Boolean).join(", ")}
                    </small>
                  )}
                </div>
              </div>

              <div className="hc-details-grid">
                <div className="hc-detail-box alert">
                  <span>
                    <AlertTriangle size={13} /> Allergies
                  </span>
                  <b>{survey?.allergies || "None added"}</b>
                </div>
                <div className="hc-detail-box">
                  <span>
                    <Pill size={13} /> Daily Medicines
                  </span>
                  <b>{survey?.currentMedications || "None listed"}</b>
                </div>
                <div className="hc-detail-box span-2">
                  <span>
                    <PhoneCall size={13} /> Emergency Contact
                  </span>
                  <b>{emergencyPhoneText}</b>
                </div>
              </div>

              {survey?.conditions && survey.conditions.length > 0 && (
                <div className="hc-conditions-row">
                  {survey.conditions.slice(0, 4).map((c) => (
                    <span key={c} className="hc-condition-chip">
                      {c}
                    </span>
                  ))}
                </div>
              )}

              <div className="hc-footer-row">
                <span>Always saved on your device for emergencies</span>
                <span className="hc-lang-tag">{preferredLanguage.toUpperCase()}</span>
              </div>
            </article>

            {/* ALWAYS-VISIBLE HOSPITAL SCAN QR PANEL */}
            <article className="health-card-face health-card-qr-panel">
              <div className="hc-back-header">
                <div className="hc-qr-title-group">
                  <QrCode size={18} aria-hidden="true" />
                  <strong>Hospital Scan QR</strong>
                </div>
                <span className="hc-id tabular-nums">{cardId}</span>
              </div>

              <div className="health-card-qr-wrap">
                <QRCodeSVG
                  value={qrPayload}
                  size={212}
                  bgColor="#ffffff"
                  fgColor="#07101f"
                  level="M"
                  includeMargin
                />
              </div>

              <p className="hc-back-note">
                Point any phone camera at this QR code to view <b>{fullName}</b>’s blood group, allergies, medicines, and emergency contact—no internet or app required.
              </p>

              <div className="hc-controls no-print">
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => setFullScreen(true)}
                >
                  <Maximize2 size={15} /> Enlarge for Scanner
                </button>
                <Link href="/" className="secondary-button">
                  <ArrowLeft size={15} /> Back Home
                </Link>
              </div>
            </article>
          </section>

          <section className="panel hc-tip-grid">
            <div className="hc-tip-item">
              <ShieldCheck size={20} />
              <div>
                <h3>Works Without Internet</h3>
                <p>
                  Your health card details are safely saved on this device so you can show doctors even inside hospital basements or while traveling.
                </p>
              </div>
            </div>
            <div className="hc-tip-item">
              <QrCode size={20} />
              <div>
                <h3>Readable by Any Camera</h3>
                <p>
                  Hospital staff do not need to install MediCard—any smartphone camera reads your blood group, allergies, and emergency contact right away.
                </p>
              </div>
            </div>
          </section>
        </>
      ) : (
        <div className="hc-fullscreen-box">
          <div className="fullscreen-card-bar no-print">
            <button
              type="button"
              className="secondary-button"
              onClick={() => setFullScreen(false)}
            >
              <Minimize2 size={16} /> Exit Full Screen
            </button>
            <button
              type="button"
              className="secondary-button"
              onClick={() => void handleCopyDetails()}
            >
              {copied ? <Check size={15} /> : <Copy size={15} />}
              {copied ? "Copied Info" : "Copy Details"}
            </button>
          </div>

          <article className="health-card-face health-card-qr-panel is-enlarged">
            <div className="hc-back-header">
              <div className="hc-qr-title-group">
                <QrCode size={20} aria-hidden="true" />
                <strong>{fullName}</strong>
              </div>
              <span className="hc-id tabular-nums">{cardId}</span>
            </div>

            <div className="health-card-qr-wrap">
              <QRCodeSVG
                value={qrPayload}
                size={270}
                bgColor="#ffffff"
                fgColor="#07101f"
                level="M"
                includeMargin
              />
            </div>

            <div className="hc-fullscreen-summary">
              <span>
                <b>Blood:</b> {survey?.bloodGroup || "Not set"}
              </span>
              <span>
                <b>Allergies:</b> {survey?.allergies || "None"}
              </span>
              <span>
                <b>Emergency:</b> {emergencyPhoneText}
              </span>
            </div>
          </article>
        </div>
      )}
    </div>
  );
}
