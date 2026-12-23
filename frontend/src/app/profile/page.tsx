"use client";

import {
  Building2,
  CheckCircle2,
  Copy,
  FileText,
  Globe2,
  HeartPulse,
  KeyRound,
  LockKeyhole,
  MapPin,
  Phone,
  Plus,
  QrCode,
  Save,
  ShieldCheck,
  Stethoscope,
  Trash2,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  type AccountPortalType,
  type HospitalInviteSummary,
  type PatientHealthSurvey,
  createHospitalInviteApi,
  listHospitalInvitesApi,
} from "@/lib/api";
import {
  type AppLanguage,
  CLINICAL_DEPARTMENTS,
  ENGLISH_LANGUAGE,
  HOSPITAL_FACILITY_TYPES,
  INDIAN_LANGUAGES,
  INDIAN_STATES_AND_UTS,
  INTL_LANGUAGES,
  MEDICAL_SPECIALIZATIONS,
} from "@/lib/i18n/languages";
import { getTranslations } from "@/lib/i18n/translations";
import { useMediCard } from "@/components/MediCardProvider";
import { PatientHealthSurveyForm } from "@/components/PatientHealthSurveyForm";

export default function ProfilePage() {
  const {
    firebaseUser,
    accountUser,
    accountType,
    userProfile,
    clinicalToken,
    preferredLanguage,
    setPreferredLanguage,
    saveFullProfile,
    requestConfirm,
    deleteAccount,
  } = useMediCard();

  const t = getTranslations(preferredLanguage);

  const portalType: AccountPortalType =
    userProfile?.accountType || accountUser?.accountType || accountType;
  const isHospitalVerified = Boolean(userProfile?.hospitalVerified);

  const [displayName, setDisplayName] = useState("");
  const [specialization, setSpecialization] = useState(MEDICAL_SPECIALIZATIONS[0]);
  const [licenseNumber, setLicenseNumber] = useState("");
  const [department, setDepartment] = useState("");
  const [experienceYears, setExperienceYears] = useState("");
  const [consultationFee, setConsultationFee] = useState("");
  const [shiftHours, setShiftHours] = useState("");

  const [facilityName, setFacilityName] = useState("");
  const [facilityType, setFacilityType] = useState(HOSPITAL_FACILITY_TYPES[0]);
  const [bedCount, setBedCount] = useState("");
  const [icuBeds, setIcuBeds] = useState("");
  const [departments, setDepartments] = useState<string[]>([]);
  const [insuranceAccepted, setInsuranceAccepted] = useState("");

  const [phone, setPhone] = useState("");
  const [emergencyPhone, setEmergencyPhone] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("Maharashtra");
  const [postalCode, setPostalCode] = useState("");
  const [country, setCountry] = useState("India");
  const [website, setWebsite] = useState("");
  const [bio, setBio] = useState("");
  const [languagesSpoken, setLanguagesSpoken] = useState<string[]>(["en", "hi"]);
  const [defaultLang, setDefaultLang] = useState<AppLanguage>(preferredLanguage);

  const [saving, setSaving] = useState(false);
  const [surveySaving, setSurveySaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState("");
  const [errorBanner, setErrorBanner] = useState("");

  // Hospital invite codes state
  const [invites, setInvites] = useState<HospitalInviteSummary[]>([]);
  const [inviteLabel, setInviteLabel] = useState("");
  const [inviteBusy, setInviteBusy] = useState(false);
  const [newlyCreatedCode, setNewlyCreatedCode] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [inviteError, setInviteError] = useState("");

  useEffect(() => {
    const fallbackName =
      userProfile?.displayName ||
      accountUser?.displayName ||
      firebaseUser?.displayName ||
      accountUser?.username ||
      "";
    setDisplayName(fallbackName);
    setSpecialization(userProfile?.specialization || MEDICAL_SPECIALIZATIONS[0]);
    setLicenseNumber(userProfile?.licenseNumber || "");
    setDepartment(userProfile?.department || "");
    setExperienceYears(
      userProfile?.experienceYears !== undefined ? String(userProfile.experienceYears) : ""
    );
    setConsultationFee(userProfile?.consultationFee || "");
    setShiftHours(userProfile?.shiftHours || "");
    setFacilityName(userProfile?.facilityName || "");
    setFacilityType(userProfile?.facilityType || HOSPITAL_FACILITY_TYPES[0]);
    setBedCount(userProfile?.bedCount !== undefined ? String(userProfile.bedCount) : "");
    setIcuBeds(userProfile?.icuBeds !== undefined ? String(userProfile.icuBeds) : "");
    setDepartments(userProfile?.departments ?? []);
    setInsuranceAccepted(userProfile?.insuranceAccepted || "");
    setPhone(userProfile?.phone || "");
    setEmergencyPhone(userProfile?.emergencyPhone || "");
    setAddress(userProfile?.address || "");
    setCity(userProfile?.city || "");
    setStateName(userProfile?.state || "Maharashtra");
    setPostalCode(userProfile?.postalCode || "");
    setCountry(userProfile?.country || "India");
    setWebsite(userProfile?.website || "");
    setBio(userProfile?.bio || "");
    setLanguagesSpoken(
      userProfile?.languagesSpoken && userProfile.languagesSpoken.length > 0
        ? userProfile.languagesSpoken
        : ["en", "hi"]
    );
    setDefaultLang((userProfile?.preferredLanguage as AppLanguage) || preferredLanguage);
  }, [firebaseUser, accountUser, userProfile, preferredLanguage]);

  useEffect(() => {
    if (portalType !== "hospital" || !clinicalToken) return;
    let active = true;
    void listHospitalInvitesApi(clinicalToken)
      .then((list) => {
        if (active) setInvites(list);
      })
      .catch(() => {
        // Ignore silent load errors when offline
      });
    return () => {
      active = false;
    };
  }, [portalType, clinicalToken]);

  const emailOrHandle = firebaseUser?.email || accountUser?.username || "";

  const initials =
    (displayName || emailOrHandle || "MC")
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || "")
      .join("") || "MC";

  const completionPercent = useMemo(() => {
    const survey = userProfile?.healthSurvey;
    const checks =
      portalType === "patient"
        ? [
            displayName,
            phone,
            city,
            stateName,
            survey?.ageGroup || "",
            survey?.bloodGroup && survey.bloodGroup !== "Unknown" ? survey.bloodGroup : "",
            survey?.allergies || "",
            survey?.emergencyContactPhone || "",
          ]
        : portalType === "doctor"
        ? [
            displayName,
            specialization,
            licenseNumber,
            phone,
            city,
            stateName,
            shiftHours,
            languagesSpoken.length > 0 ? "ok" : "",
          ]
        : [
            facilityName || displayName,
            facilityType,
            licenseNumber,
            emergencyPhone || phone,
            city,
            stateName,
            bedCount,
            departments.length > 0 ? "ok" : "",
          ];
    const filled = checks.filter((val) => String(val).trim().length > 0).length;
    return Math.round((filled / checks.length) * 100);
  }, [
    portalType,
    displayName,
    specialization,
    licenseNumber,
    phone,
    emergencyPhone,
    city,
    stateName,
    shiftHours,
    languagesSpoken,
    facilityName,
    facilityType,
    bedCount,
    departments,
    userProfile?.healthSurvey,
  ]);

  function toggleLanguageSpoken(code: string) {
    setLanguagesSpoken((prev) =>
      prev.includes(code) ? prev.filter((item) => item !== code) : [...prev, code]
    );
  }

  function toggleDepartment(name: string) {
    setDepartments((prev) =>
      prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name]
    );
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setSavedBanner("");
    setErrorBanner("");
    try {
      const parsedExp =
        experienceYears.trim() === "" ? undefined : Math.max(0, Number(experienceYears));
      const parsedBeds = bedCount.trim() === "" ? undefined : Math.max(0, Number(bedCount));
      const parsedIcu = icuBeds.trim() === "" ? undefined : Math.max(0, Number(icuBeds));

      await saveFullProfile({
        displayName: displayName.trim(),
        accountType: portalType,
        specialization: portalType === "doctor" ? specialization : "",
        licenseNumber:
          portalType === "hospital" && isHospitalVerified
            ? userProfile?.licenseNumber || licenseNumber.trim()
            : licenseNumber.trim(),
        department: department.trim(),
        experienceYears: Number.isFinite(parsedExp) ? parsedExp : undefined,
        consultationFee: consultationFee.trim(),
        shiftHours: shiftHours.trim(),
        facilityName: facilityName.trim(),
        facilityType: portalType === "hospital" ? facilityType : "",
        bedCount: Number.isFinite(parsedBeds) ? parsedBeds : undefined,
        icuBeds: Number.isFinite(parsedIcu) ? parsedIcu : undefined,
        departments,
        insuranceAccepted: insuranceAccepted.trim(),
        phone: phone.trim(),
        emergencyPhone: emergencyPhone.trim(),
        address: address.trim(),
        city: city.trim(),
        state: stateName,
        postalCode: postalCode.trim(),
        country: country.trim() || "India",
        website: website.trim(),
        bio: bio.trim(),
        languagesSpoken,
        preferredLanguage: defaultLang,
      });

      setPreferredLanguage(defaultLang);
      setSavedBanner(t.profile.savedMsg);
      window.setTimeout(() => setSavedBanner(""), 4500);
    } catch (reason) {
      setErrorBanner(
        reason instanceof Error ? reason.message : "Could not save profile changes."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSavePatientSurvey(survey: PatientHealthSurvey) {
    setSurveySaving(true);
    setSavedBanner("");
    setErrorBanner("");
    try {
      await saveFullProfile({
        displayName: displayName.trim() || undefined,
        accountType: "patient",
        onboardingCompleted: true,
        healthSurvey: survey,
      });
      setSavedBanner("Health survey updated. You can import it anytime into Travel Aid.");
      window.setTimeout(() => setSavedBanner(""), 4500);
    } catch (reason) {
      setErrorBanner(
        reason instanceof Error ? reason.message : "Could not save health survey."
      );
    } finally {
      setSurveySaving(false);
    }
  }

  async function handleGenerateInvite() {
    if (!clinicalToken) {
      setInviteError("Sign in with a hospital account session to generate invite codes.");
      return;
    }
    setInviteBusy(true);
    setInviteError("");
    setNewlyCreatedCode(null);
    setCopiedCode(false);
    try {
      const res = await createHospitalInviteApi(clinicalToken, {
        label: inviteLabel.trim() || "Partner hospital onboarding",
        ttlHours: 72,
      });
      setNewlyCreatedCode(res.invite.code);
      setInvites(res.invites);
      setInviteLabel("");
    } catch (reason) {
      setInviteError(reason instanceof Error ? reason.message : "Could not create invite code.");
    } finally {
      setInviteBusy(false);
    }
  }

  async function copyInviteCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  }

  const portalBadgeLabel =
    portalType === "patient"
      ? "Patient Portal"
      : portalType === "hospital"
      ? isHospitalVerified
        ? "Verified Hospital"
        : t.status.hospitalPortal
      : t.status.doctorPortal;

  return (
    <div className="page-stack">
      <section className="page-header">
        <div>
          <p className="eyebrow">{t.profile.eyebrow}</p>
          <h1>{t.profile.title}</h1>
          <p className="muted">{t.profile.subtitle}</p>
        </div>
        <div className="profile-completion-readout" aria-label={t.profile.completion}>
          <span>{t.profile.completion}</span>
          <strong className="tabular-nums">{completionPercent}%</strong>
          <div className="completion-track" aria-hidden="true">
            <div className="completion-fill" style={{ width: `${completionPercent}%` }} />
          </div>
        </div>
      </section>

      {/* Identity summary band */}
      <section className="panel profile-hero-band">
        <div className="profile-avatar-lg" aria-hidden="true">
          {initials}
        </div>
        <div className="profile-hero-info">
          <div className="profile-hero-name-row">
            <h2>
              {displayName || (portalType === "hospital" ? facilityName : "MediCard User")}
            </h2>
            <span className="profile-role-text">
              {portalType === "patient" ? (
                <>
                  <HeartPulse size={13} aria-hidden="true" /> {portalBadgeLabel}
                </>
              ) : portalType === "doctor" ? (
                <>
                  <Stethoscope size={13} aria-hidden="true" /> {portalBadgeLabel}
                </>
              ) : (
                <>
                  <Building2 size={13} aria-hidden="true" /> {portalBadgeLabel}
                </>
              )}
            </span>
          </div>
          <p className="muted">
            {emailOrHandle}
            {city ? ` · ${city}` : ""}
            {stateName ? `, ${stateName}` : ""}
          </p>
        </div>
        <div className="profile-hero-meta">
          {portalType === "patient" ? (
            <span className="muted-meta">
              <HeartPulse size={14} aria-hidden="true" />
              Blood group: {userProfile?.healthSurvey?.bloodGroup || "Not added"}
            </span>
          ) : (
            <span className="muted-meta">
              <ShieldCheck size={14} aria-hidden="true" />
              {licenseNumber || "Registration not added"}
            </span>
          )}
          {(emergencyPhone || phone) && (
            <span className="muted-meta tabular-nums">
              <Phone size={14} aria-hidden="true" />
              {emergencyPhone || phone}
            </span>
          )}
        </div>
      </section>

      {/* Quick QR Health Card Banner */}
      <section className="panel profile-qr-banner">
        <div className="profile-qr-banner-info">
          <div className="icon-tile">
            <QrCode size={22} />
          </div>
          <div>
            <h3>My Hospital QR Health Card</h3>
            <p className="muted">
              Show your blood group, allergies, daily medicines, and emergency contact as a scannable card—works offline too.
            </p>
          </div>
        </div>
        <Link href="/health-card" className="primary-button">
          <QrCode size={16} /> Open QR Card
        </Link>
      </section>

      {savedBanner && (
        <div className="success-banner" role="status">
          <CheckCircle2 size={16} aria-hidden="true" />
          <span>{savedBanner}</span>
        </div>
      )}
      {errorBanner && (
        <div className="error-banner" role="alert">
          <span>{errorBanner}</span>
        </div>
      )}

      {/* Patient Health Survey Section (outside main form to avoid nested forms) */}
      {portalType === "patient" && (
        <section className="panel profile-section">
          <div className="section-heading workspace-hub-header">
            <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
              <HeartPulse size={16} aria-hidden="true" />
              <div>
                <h2>My Basic Health Survey</h2>
                <p className="muted">
                  Keep your allergies, medications, conditions, and emergency contact up to date.
                </p>
              </div>
            </div>
            <Link href="/travel-kit" className="secondary-button">
              Open Travel Aid
            </Link>
          </div>

          <PatientHealthSurveyForm
            key={userProfile?.healthSurvey?.completedAt || "patient-survey"}
            initialValue={userProfile?.healthSurvey}
            submitLabel="Update Health Survey"
            submittingLabel="Saving survey…"
            busy={surveySaving}
            requireConsent={false}
            onSubmit={handleSavePatientSurvey}
          />
        </section>
      )}

      {/* Hospital Verification Invite Code Manager */}
      {portalType === "hospital" && (
        <section className="panel profile-section">
          <div className="section-heading">
            <KeyRound size={16} aria-hidden="true" />
            <div>
              <h2>Hospital Verification &amp; Invite Codes</h2>
              <p className="muted">
                Generate single-use invite codes (72-hour validity) to onboard partner hospital branches or departments securely.
              </p>
            </div>
          </div>

          <div className="hospital-status-line">
            <span className="muted-meta">
              <ShieldCheck size={15} aria-hidden="true" />
              {isHospitalVerified
                ? `Verified via ${userProfile?.verificationMethod || "code"}${
                    licenseNumber ? ` · Reg. ID: ${licenseNumber}` : ""
                  }`
                : "Pending registration code verification"}
            </span>
          </div>

          <div className="hospital-invite-create-row">
            <input
              placeholder="Branch or team label (e.g., West Wing Clinic)"
              value={inviteLabel}
              onChange={(e) => setInviteLabel(e.target.value)}
            />
            <button
              type="button"
              className="primary-button"
              onClick={() => void handleGenerateInvite()}
              disabled={inviteBusy || !clinicalToken}
            >
              <Plus size={14} aria-hidden="true" />
              {inviteBusy ? "Generating…" : "Generate Invite Code"}
            </button>
          </div>

          {inviteError && <p className="error-message">{inviteError}</p>}

          {newlyCreatedCode && (
            <div className="hospital-preview-code" role="status">
              <div>
                <span>Share this single-use code (shown once): </span>
                <strong className="tabular-nums">{newlyCreatedCode}</strong>
              </div>
              <button
                type="button"
                className="secondary-button"
                onClick={() => void copyInviteCode(newlyCreatedCode)}
              >
                <Copy size={13} /> {copiedCode ? "Copied" : "Copy"}
              </button>
            </div>
          )}

          {invites.length > 0 && (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Label</th>
                    <th>Status</th>
                    <th>Used By</th>
                    <th>Expires</th>
                  </tr>
                </thead>
                <tbody>
                  {invites.map((inv) => (
                    <tr key={inv.id}>
                      <td>{inv.label}</td>
                      <td>{inv.used ? "Used" : "Active"}</td>
                      <td>{inv.usedBy || "—"}</td>
                      <td className="tabular-nums">
                        {new Date(inv.expiresAt).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      <form className="profile-form-stack" onSubmit={handleSubmit}>
        {/* 1. Identity & Locked Portal Type */}
        <section className="panel profile-section">
          <div className="section-heading">
            <UserRound size={16} aria-hidden="true" />
            <div>
              <h2>{t.profile.accountDetails}</h2>
              <p className="muted">
                Your portal role is locked to this account for security and access control.
              </p>
            </div>
          </div>

          <div className="profile-locked-role">
            <LockKeyhole size={14} aria-hidden="true" />
            <span>
              Account type:{" "}
              <strong style={{ textTransform: "capitalize" }}>{portalType}</strong>
            </span>
          </div>

          <div className="profile-grid-2">
            <label>
              {portalType === "hospital" ? t.profile.facilityName : t.profile.fullName}
              <input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={
                  portalType === "patient"
                    ? "Priya Patel"
                    : portalType === "doctor"
                    ? "Dr. Ananya Sharma"
                    : "Apollo Care Hospital"
                }
                required
              />
            </label>
            {portalType !== "patient" ? (
              <label>
                {portalType === "doctor" ? t.profile.licenseNumber : t.profile.regNumber}
                <input
                  value={licenseNumber}
                  onChange={(e) => setLicenseNumber(e.target.value)}
                  disabled={portalType === "hospital" && isHospitalVerified}
                  placeholder={
                    portalType === "doctor"
                      ? "NMC / State Council No."
                      : "NABH / HFR Registry ID"
                  }
                />
              </label>
            ) : (
              <label>
                {t.profile.phone}
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                />
              </label>
            )}
          </div>
        </section>

        {/* 2. Role-specific Credentials / Facility Details */}
        {portalType === "doctor" && (
          <section className="panel profile-section">
            <div className="section-heading">
              <Stethoscope size={16} aria-hidden="true" />
              <div>
                <h2>{t.profile.professionalDetails}</h2>
                <p className="muted">
                  Clinical specialty, hospital affiliation, experience, and OPD timings.
                </p>
              </div>
            </div>

            <div className="profile-grid-2">
              <label>
                {t.profile.specialization}
                <select
                  className="ws-select"
                  value={specialization}
                  onChange={(e) => setSpecialization(e.target.value)}
                >
                  {MEDICAL_SPECIALIZATIONS.map((spec) => (
                    <option key={spec} value={spec}>
                      {spec}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t.profile.department}
                <input
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="Cardiology / Emergency / OPD"
                />
              </label>
              <label>
                {t.profile.facilityName}
                <input
                  value={facilityName}
                  onChange={(e) => setFacilityName(e.target.value)}
                  placeholder="Primary affiliated hospital or clinic"
                />
              </label>
              <label>
                {t.profile.shiftHours}
                <input
                  value={shiftHours}
                  onChange={(e) => setShiftHours(e.target.value)}
                  placeholder="Mon–Sat · 09:30 AM – 05:00 PM"
                />
              </label>
              <label>
                {t.profile.experienceYears}
                <input
                  type="number"
                  min={0}
                  max={80}
                  value={experienceYears}
                  onChange={(e) => setExperienceYears(e.target.value)}
                  placeholder="8"
                />
              </label>
              <label>
                {t.profile.consultationFee}
                <input
                  value={consultationFee}
                  onChange={(e) => setConsultationFee(e.target.value)}
                  placeholder="₹800"
                />
              </label>
            </div>
          </section>
        )}

        {portalType === "hospital" && (
          <section className="panel profile-section">
            <div className="section-heading">
              <Building2 size={16} aria-hidden="true" />
              <div>
                <h2>{t.profile.facilityDetails}</h2>
                <p className="muted">
                  Capacity, trauma &amp; specialty departments, and accepted cashless insurers.
                </p>
              </div>
            </div>

            <div className="profile-grid-2">
              <label>
                {t.profile.facilityType}
                <select
                  className="ws-select"
                  value={facilityType}
                  onChange={(e) => setFacilityType(e.target.value)}
                >
                  {HOSPITAL_FACILITY_TYPES.map((ft) => (
                    <option key={ft} value={ft}>
                      {ft}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t.profile.shiftHours}
                <input
                  value={shiftHours}
                  onChange={(e) => setShiftHours(e.target.value)}
                  placeholder="24×7 Emergency · OPD 08:00 AM – 08:00 PM"
                />
              </label>
              <label>
                {t.profile.bedCount}
                <input
                  type="number"
                  min={0}
                  value={bedCount}
                  onChange={(e) => setBedCount(e.target.value)}
                  placeholder="120"
                />
              </label>
              <label>
                {t.profile.icuBeds}
                <input
                  type="number"
                  min={0}
                  value={icuBeds}
                  onChange={(e) => setIcuBeds(e.target.value)}
                  placeholder="24"
                />
              </label>
            </div>

            <label className="profile-full-field">
              {t.profile.insuranceAccepted}
              <input
                value={insuranceAccepted}
                onChange={(e) => setInsuranceAccepted(e.target.value)}
                placeholder="Ayushman Bharat, Star Health, HDFC Ergo, CGHS, International TPA"
              />
            </label>

            <div className="profile-checkbox-block">
              <span className="field-label">{t.profile.departments}</span>
              <div className="profile-toggle-grid">
                {CLINICAL_DEPARTMENTS.map((dept) => {
                  const selected = departments.includes(dept);
                  return (
                    <button
                      key={dept}
                      type="button"
                      className={`profile-toggle-item ${selected ? "selected" : ""}`}
                      onClick={() => toggleDepartment(dept)}
                      aria-pressed={selected}
                    >
                      {dept}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* 3. Contact & Location */}
        <section className="panel profile-section">
          <div className="section-heading">
            <MapPin size={16} aria-hidden="true" />
            <div>
              <h2>{t.profile.contactLocation}</h2>
              <p className="muted">
                Direct contact lines and location details across India or abroad.
              </p>
            </div>
          </div>

          <div className="profile-grid-2">
            {portalType !== "patient" && (
              <label>
                {t.profile.phone}
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                />
              </label>
            )}
            <label>
              {t.profile.emergencyPhone}
              <input
                type="tel"
                value={emergencyPhone}
                onChange={(e) => setEmergencyPhone(e.target.value)}
                placeholder="+91 22 4000 1080"
              />
            </label>
            <label className="span-2">
              {t.profile.address}
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Building, street, landmark"
              />
            </label>
            <label>
              {t.profile.city}
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Mumbai / New Delhi / Chennai"
              />
            </label>
            <label>
              {t.profile.state}
              <select
                className="ws-select"
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
              >
                {INDIAN_STATES_AND_UTS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t.profile.postalCode}
              <input
                value={postalCode}
                onChange={(e) => setPostalCode(e.target.value)}
                placeholder="400001"
              />
            </label>
            <label>
              {t.profile.country}
              <input
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="India"
              />
            </label>
            {portalType !== "patient" && (
              <label className="span-2">
                {t.profile.website}
                <input
                  type="url"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="https://hospital.example.in"
                />
              </label>
            )}
            <label className="span-2">
              {portalType === "patient" ? "Additional care notes" : t.profile.bio}
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder={
                  portalType === "patient"
                    ? "Preferred hospital, mobility needs, or notes for visiting doctors."
                    : portalType === "doctor"
                    ? "Qualifications, fellowships, areas of interest, and patient care focus."
                    : "Brief overview of specialties, accreditations, and emergency services."
                }
              />
            </label>
          </div>
        </section>

        {/* 4. Languages & Preferences */}
        <section className="panel profile-section">
          <div className="section-heading">
            <Globe2 size={16} aria-hidden="true" />
            <div>
              <h2>{t.profile.preferences}</h2>
              <p className="muted">
                Choose your default workspace language and the languages you speak.
              </p>
            </div>
          </div>

          <label className="profile-lang-default">
            {t.profile.defaultLanguage}
            <select
              className="ws-select"
              value={defaultLang}
              onChange={(e) => setDefaultLang(e.target.value as AppLanguage)}
            >
              <option value={ENGLISH_LANGUAGE.code}>English</option>
              <optgroup label="Indian Languages (22)">
                {INDIAN_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.nativeLabel} — {l.label} ({l.region})
                  </option>
                ))}
              </optgroup>
              <optgroup label="International">
                {INTL_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.nativeLabel} — {l.label}
                  </option>
                ))}
              </optgroup>
            </select>
          </label>

          <div className="profile-checkbox-block">
            <span className="field-label">
              {t.profile.languagesSpoken} ({languagesSpoken.length})
            </span>
            <div className="profile-toggle-grid">
              {[ENGLISH_LANGUAGE, ...INDIAN_LANGUAGES].map((lang) => {
                const selected = languagesSpoken.includes(lang.code);
                return (
                  <button
                    key={lang.code}
                    type="button"
                    className={`profile-toggle-item ${selected ? "selected" : ""}`}
                    onClick={() => toggleLanguageSpoken(lang.code)}
                    aria-pressed={selected}
                  >
                    <span>{lang.nativeLabel}</span>
                    {lang.code !== "en" && <small>{lang.label}</small>}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <div className="profile-save-bar">
          <span className="muted">{t.profile.syncNote}</span>
          <button type="submit" className="primary-button" disabled={saving}>
            <Save size={15} aria-hidden="true" />
            {saving ? t.profile.savingBtn : t.profile.saveBtn}
          </button>
        </div>
      </form>

      {/* Terms of Service, Privacy Policy & Account Deletion */}
      <section className="panel profile-section" id="legal-and-account">
        <div className="section-heading">
          <ShieldCheck size={16} aria-hidden="true" />
          <div>
            <h2>Policies &amp; Account Controls</h2>
            <p className="muted">
              Review how MediCard protects your privacy or manage your account permanently.
            </p>
          </div>
        </div>

        <div className="profile-legal-grid">
          <Link href="/legal?tab=terms" className="profile-legal-link">
            <FileText size={18} />
            <div>
              <b>Terms of Service</b>
              <small>Simple rules for safe use of MediCard and emergency guidance.</small>
            </div>
          </Link>
          <Link href="/legal?tab=privacy" className="profile-legal-link">
            <ShieldCheck size={18} />
            <div>
              <b>Privacy Policy</b>
              <small>How your health details, QR card, and offline data stay private.</small>
            </div>
          </Link>
        </div>

        <div className="danger-zone-box" id="danger-zone">
          <div>
            <h3>Delete Account</h3>
            <p className="muted">
              Permanently remove your MediCard profile, saved health survey, chat history, and offline copies from this device.
            </p>
          </div>
          <button
            type="button"
            className="danger-outline-btn"
            onClick={() =>
              requestConfirm({
                title: "Delete your MediCard account?",
                description:
                  "This permanently removes your profile, health survey, saved chat history, and offline device copies. This action cannot be undone.",
                details: [],
                confirmLabel: "Yes, Delete Account",
                destructive: true,
                onConfirm: async () => {
                  await deleteAccount();
                },
              })
            }
          >
            <Trash2 size={15} /> Delete Account
          </button>
        </div>
      </section>
    </div>
  );
}
