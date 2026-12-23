"use client";

import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Fingerprint,
  Globe2,
  HeartPulse,
  KeyRound,
  LockKeyhole,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";
import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import {
  type AccountPortalType,
  type AuthAccountSummary,
  type PatientHealthSurvey,
  checkHospitalVerificationCodeApi,
  getAuthStatus,
  requestHospitalVerificationCode,
  signInAccount,
  signInWithCredential,
  signUpAccount,
} from "@/lib/api";
import {
  type AppLanguage,
  ENGLISH_LANGUAGE,
  HOSPITAL_FACILITY_TYPES,
  INDIAN_LANGUAGES,
  INDIAN_STATES_AND_UTS,
  INTL_LANGUAGES,
  MEDICAL_SPECIALIZATIONS,
} from "@/lib/i18n/languages";
import { getTranslations } from "@/lib/i18n/translations";
import { PatientHealthSurveyForm } from "./PatientHealthSurveyForm";
import { PWAInstallButton } from "./PWAInstallButton";

type AuthMode = "signin" | "signup";
type PortalPurpose = "patient" | "care_team";

export function AuthPortal({
  preferredLanguage,
  onLanguageChange,
  onGoogleSignIn,
  onAccountSuccess,
  isSigningIn,
  notice,
}: {
  preferredLanguage: AppLanguage;
  onLanguageChange: (lang: AppLanguage) => void;
  onGoogleSignIn: (
    accountType: AccountPortalType,
    hospitalMeta?: {
      verificationCode: string;
      registrationNumber: string;
      facilityName: string;
    }
  ) => Promise<void>;
  onAccountSuccess: (token: string, user: AuthAccountSummary) => void;
  isSigningIn: boolean;
  notice: string | null;
}) {
  const t = getTranslations(preferredLanguage);
  const [authMode, setAuthMode] = useState<AuthMode>("signin");
  const [purpose, setPurpose] = useState<PortalPurpose>("patient");
  const [careTeamType, setCareTeamType] = useState<"doctor" | "hospital">("doctor");
  const [trustedIssuer, setTrustedIssuer] = useState("trusted-clinic");

  // Active resolved account type
  const accountType: AccountPortalType = purpose === "patient" ? "patient" : careTeamType;

  // Patient signup wizard step (1 = account details, 2 = health survey)
  const [patientStep, setPatientStep] = useState<1 | 2>(1);

  // Credentials
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // Profile fields
  const [fullName, setFullName] = useState("");
  const [specialization, setSpecialization] = useState(MEDICAL_SPECIALIZATIONS[0]);
  const [facilityType, setFacilityType] = useState(HOSPITAL_FACILITY_TYPES[0]);
  const [licenseNumber, setLicenseNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("Maharashtra");

  // Hospital verification code state
  const [verificationCode, setVerificationCode] = useState("");
  const [otpSending, setOtpSending] = useState(false);
  const [otpChecking, setOtpChecking] = useState(false);
  const [otpSentInfo, setOtpSentInfo] = useState<{
    message: string;
    delivery: "email" | "preview";
    previewCode?: string;
    expiresAt: number;
  } | null>(null);
  const [codeVerifiedMethod, setCodeVerifiedMethod] = useState<string | null>(null);
  const [codeFeedback, setCodeFeedback] = useState<string>("");
  const [secondsLeft, setSecondsLeft] = useState(0);

  // Optional verified identity token
  const [credentialText, setCredentialText] = useState("");

  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void getAuthStatus().then((status) => {
      if (status.trustedIssuer) setTrustedIssuer(status.trustedIssuer);
    });
  }, []);

  useEffect(() => {
    if (!otpSentInfo) {
      setSecondsLeft(0);
      return;
    }
    const updateTimer = () => {
      const remaining = Math.max(0, Math.round((otpSentInfo.expiresAt - Date.now()) / 1000));
      setSecondsLeft(remaining);
    };
    updateTimer();
    const id = window.setInterval(updateTimer, 1000);
    return () => window.clearInterval(id);
  }, [otpSentInfo]);

  // Reset code verification status if email or registration number changes
  useEffect(() => {
    setCodeVerifiedMethod(null);
    setCodeFeedback("");
  }, [username, licenseNumber, accountType]);

  function switchPurpose(nextPurpose: PortalPurpose) {
    setPurpose(nextPurpose);
    setPatientStep(1);
    setFormError("");
    setCodeFeedback("");
  }

  function switchCareTeam(nextType: "doctor" | "hospital") {
    setCareTeamType(nextType);
    setFormError("");
    setCodeFeedback("");
  }

  function switchAuthMode(nextMode: AuthMode) {
    setAuthMode(nextMode);
    setPatientStep(1);
    setFormError("");
    setCodeFeedback("");
  }

  async function handleRequestHospitalCode() {
    setFormError("");
    setCodeFeedback("");
    const email = username.trim().toLowerCase();
    const regNo = licenseNumber.trim().toUpperCase();
    if (!fullName.trim()) {
      setFormError("Please enter your hospital or facility name first.");
      return;
    }
    if (!/^[A-Z0-9/_-]{5,40}$/.test(regNo)) {
      setFormError("Enter a valid NABH / HFR registration number (5–40 letters, digits, /, -, _).");
      return;
    }
    if (!email.includes("@")) {
      setFormError("Enter an official hospital email address to receive the verification code.");
      return;
    }
    setOtpSending(true);
    try {
      const res = await requestHospitalVerificationCode({
        email,
        registrationNumber: regNo,
        facilityName: fullName.trim(),
      });
      setOtpSentInfo({
        message: res.message,
        delivery: res.delivery,
        previewCode: res.previewCode,
        expiresAt: Date.now() + res.expiresInSeconds * 1000,
      });
      if (res.delivery === "preview" && res.previewCode) {
        setVerificationCode(res.previewCode);
      }
      setCodeFeedback(
        res.delivery === "preview"
          ? "Preview verification code generated and filled below. Click Verify to confirm."
          : res.message
      );
    } catch (reason) {
      setFormError(reason instanceof Error ? reason.message : "Could not send verification code.");
    } finally {
      setOtpSending(false);
    }
  }

  async function handleVerifyHospitalCode() {
    setFormError("");
    setCodeFeedback("");
    const code = verificationCode.trim();
    if (!code) {
      setFormError("Enter the verification code or hospital invite code first.");
      return;
    }
    setOtpChecking(true);
    try {
      const check = await checkHospitalVerificationCodeApi({
        email: username.trim().toLowerCase(),
        registrationNumber: licenseNumber.trim().toUpperCase(),
        code,
      });
      if (check.valid) {
        setCodeVerifiedMethod(check.method || "verified");
        setCodeFeedback("Hospital verification code confirmed.");
      } else {
        setCodeVerifiedMethod(null);
        setFormError(check.error || "Invalid or expired verification code.");
      }
    } catch {
      setFormError("Could not validate verification code right now.");
    } finally {
      setOtpChecking(false);
    }
  }

  async function handleDemoCareLogin(targetType: "doctor" | "hospital") {
    const demoEmail = targetType === "doctor" ? "doctor@medicard.in" : "hospital@medicard.in";
    const demoPass = targetType === "doctor" ? "Doctor@1234" : "Hospital@1234";
    setCareTeamType(targetType);
    setPurpose("care_team");
    setAuthMode("signin");
    setUsername(demoEmail);
    setPassword(demoPass);
    setBusy(true);
    setFormError("");
    try {
      const { accessToken, user } = await signInAccount(demoEmail, demoPass, targetType);
      onAccountSuccess(accessToken, user);
    } catch (reason) {
      setFormError(
        reason instanceof Error ? reason.message : "Unable to sign in with preview account."
      );
    } finally {
      setBusy(false);
    }
  }

  function applyDemoHospitalSignupPreset() {
    setFormError("");
    if (!fullName.trim()) setFullName("City Care Super Specialty Hospital");
    if (!licenseNumber.trim()) setLicenseNumber("NABH-DEMO-90421");
    if (!city.trim()) setCity("Mumbai");
    if (!phone.trim()) setPhone("+91 22 4000 1080");
    if (!username.trim()) setUsername("intake@citycarehospital.in");
    setVerificationCode("MC-HOSP-DEMO26");
    setCodeVerifiedMethod("env_master");
    setCodeFeedback("Demo hospital verification code MC-HOSP-DEMO26 applied.");
  }

  function handleGooglePortalClick() {
    setFormError("");
    if (authMode === "signup" && accountType === "hospital") {
      if (!licenseNumber.trim() || licenseNumber.trim().length < 5) {
        setFormError(
          "Enter your NABH / HFR registration number below (or click 'Use Demo Code (MC-HOSP-DEMO26)') before signing up with Google."
        );
        return;
      }
      if (!verificationCode.trim()) {
        setFormError(
          "Enter your hospital verification code below (or click 'Use Demo Code (MC-HOSP-DEMO26)') before signing up with Google."
        );
        return;
      }
      void onGoogleSignIn("hospital", {
        verificationCode: verificationCode.trim(),
        registrationNumber: licenseNumber.trim(),
        facilityName: fullName.trim(),
      });
      return;
    }
    void onGoogleSignIn(accountType);
  }

  async function handleSignIn(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setFormError("");
    try {
      const { accessToken, user } = await signInAccount(username, password, accountType);
      onAccountSuccess(accessToken, user);
    } catch (reason) {
      setFormError(
        reason instanceof Error ? reason.message : "Unable to sign in. Please check your details."
      );
    } finally {
      setBusy(false);
    }
  }

  async function submitPatientAccount(survey?: PatientHealthSurvey) {
    setBusy(true);
    setFormError("");
    try {
      const displayName = fullName.trim();
      const { accessToken, user } = await signUpAccount({
        username: username.trim(),
        password,
        displayName,
        accountType: "patient",
        role: "patient",
        healthSurvey: survey,
        profile: {
          accountType: "patient",
          phone: phone.trim(),
          city: city.trim(),
          state: stateName,
          country: "India",
          preferredLanguage,
          onboardingCompleted: Boolean(survey),
          ...(survey ? { healthSurvey: survey } : {}),
        },
      });
      onAccountSuccess(accessToken, user);
    } catch (reason) {
      setFormError(reason instanceof Error ? reason.message : "Unable to create patient account.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSignUpStep1(event: FormEvent) {
    event.preventDefault();
    setFormError("");
    if (password.length < 8) {
      setFormError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setFormError(t.auth.passwordMismatch);
      return;
    }

    // For patients, advance to Step 2 health survey
    if (accountType === "patient") {
      if (!fullName.trim()) {
        setFormError("Please enter your full name.");
        return;
      }
      if (!username.trim().includes("@")) {
        setFormError("Please enter a valid email address.");
        return;
      }
      setPatientStep(2);
      return;
    }

    // For hospitals, require registration number and verification code
    if (accountType === "hospital") {
      if (!licenseNumber.trim() || licenseNumber.trim().length < 5) {
        setFormError("Please enter a valid NABH / HFR registration number.");
        return;
      }
      if (!verificationCode.trim()) {
        setFormError("Enter a hospital verification code or request a 6-digit code first.");
        return;
      }
    }

    setBusy(true);
    try {
      const displayName = fullName.trim();
      const { accessToken, user } = await signUpAccount({
        username: username.trim(),
        password,
        displayName,
        accountType,
        role: accountType === "hospital" ? "coordinator" : "clinician",
        verificationCode: accountType === "hospital" ? verificationCode.trim() : undefined,
        profile: {
          accountType,
          phone: accountType === "doctor" ? phone.trim() : "",
          emergencyPhone: accountType === "hospital" ? phone.trim() : "",
          specialization: accountType === "doctor" ? specialization : "",
          licenseNumber: licenseNumber.trim(),
          facilityName: accountType === "hospital" ? displayName : "",
          facilityType: accountType === "hospital" ? facilityType : "",
          city: city.trim(),
          state: stateName,
          country: "India",
          preferredLanguage,
        },
      });
      onAccountSuccess(accessToken, user);
    } catch (reason) {
      setFormError(reason instanceof Error ? reason.message : "Unable to create account.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCredentialLogin(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setFormError("");
    try {
      const parsed = JSON.parse(credentialText);
      const { accessToken, user } = await signInWithCredential(parsed);
      onAccountSuccess(accessToken, user);
    } catch (reason) {
      setFormError(
        reason instanceof Error ? reason.message : "Invalid identity verification token."
      );
    } finally {
      setBusy(false);
    }
  }

  const portalName =
    accountType === "patient"
      ? "Patient"
      : accountType === "hospital"
      ? t.auth.hospitalTab
      : t.auth.doctorTab;

  const formattedTimer = `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, "0")}`;

  return (
    <main className="login-shell">
      <section className="login-hero-pane" aria-label="MediCard overview">
        <img
          src="/images/medicard-signin-hero.jpg"
          alt="Modern hospital coordination atrium at dusk"
          className="login-hero-img"
          referrerPolicy="no-referrer"
        />
        <div className="login-hero-scrim" aria-hidden="true" />
        <div className="login-hero-brand">
          <span className="brand-mark" aria-hidden="true">
            <Activity size={17} />
          </span>
          <span>MediCard</span>
        </div>
        <div className="login-hero-copy">
          <p className="eyebrow">{t.auth.brandTag}</p>
          <h2>{t.auth.heroHeadline}</h2>
          <p>{t.auth.heroBody}</p>
          <div className="login-hero-list">
            <div>
              <b>Patient Health &amp; Travel Portal</b>
              <span>Personal health survey, offline emergency card, and 22-language phrasebook</span>
            </div>
            <div>
              <b>Verified Hospital &amp; Doctor Portal</b>
              <span>Code-verified hospital onboarding, clinician credentials, and team scheduling</span>
            </div>
            <div>
              <b>Works Offline Everywhere</b>
              <span>Access critical allergies, blood group, and emergency numbers without signal</span>
            </div>
          </div>
        </div>
      </section>

      <section className="login-form-pane">
        <div className="login-top-utility">
          <label className="auth-lang-picker" aria-label={t.status.language}>
            <Globe2 size={14} aria-hidden="true" />
            <select
              value={preferredLanguage}
              onChange={(e) => onLanguageChange(e.target.value as AppLanguage)}
              aria-label={t.status.language}
            >
              <option value={ENGLISH_LANGUAGE.code}>English</option>
              <optgroup label="Indian Languages (22)">
                {INDIAN_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.nativeLabel} — {lang.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="International">
                {INTL_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.nativeLabel} — {lang.label}
                  </option>
                ))}
              </optgroup>
            </select>
          </label>
        </div>

        <div className="login-card">
          <p className="eyebrow">{t.auth.welcome}</p>
          <h1>
            {authMode === "signup" && accountType === "patient" && patientStep === 2
              ? "Your basic health survey"
              : authMode === "signin"
              ? t.auth.signInTitle
              : t.auth.signUpTitle}
          </h1>
          <p className="muted">
            {authMode === "signup" && accountType === "patient" && patientStep === 2
              ? "Step 2 of 2 · Helps MediCard tailor your health profile and offline emergency card."
              : authMode === "signin"
              ? "Choose Patient or Hospital & Doctor portal to continue."
              : "Register for personal care or a verified healthcare team workspace."}
          </p>

          {/* Step 2 for Patient Signup */}
          {authMode === "signup" && accountType === "patient" && patientStep === 2 ? (
            <div className="survey-step-wrap">
              <div className="step-progress-bar" aria-label="Signup progress">
                <div className="step-item completed">
                  <span className="step-num">1</span>
                  <span>Account</span>
                </div>
                <div className="step-line" aria-hidden="true" />
                <div className="step-item active">
                  <span className="step-num">2</span>
                  <span>Health Survey</span>
                </div>
              </div>

              {formError && (
                <p className="error-message" role="alert">
                  {formError}
                </p>
              )}

              <PatientHealthSurveyForm
                submitLabel="Complete & Enter MediCard"
                submittingLabel={t.auth.creatingAccount}
                busy={busy}
                onBack={() => {
                  setFormError("");
                  setPatientStep(1);
                }}
                onSkip={() => void submitPatientAccount(undefined)}
                onSubmit={(survey) => submitPatientAccount(survey)}
              />
            </div>
          ) : (
            <>
              {/* 2-Purpose Primary Switcher */}
              <div className="portal-type-grid" role="radiogroup" aria-label="Account purpose">
                <button
                  type="button"
                  role="radio"
                  aria-checked={purpose === "patient"}
                  className={`portal-type-card ${purpose === "patient" ? "active" : ""}`}
                  onClick={() => switchPurpose("patient")}
                >
                  <span className="portal-type-icon" aria-hidden="true">
                    <HeartPulse size={18} />
                  </span>
                  <span className="portal-type-text">
                    <strong>Patient</strong>
                    <span>Personal health, survey &amp; travel aid</span>
                  </span>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={purpose === "care_team"}
                  className={`portal-type-card ${purpose === "care_team" ? "active" : ""}`}
                  onClick={() => switchPurpose("care_team")}
                >
                  <span className="portal-type-icon" aria-hidden="true">
                    <Building2 size={18} />
                  </span>
                  <span className="portal-type-text">
                    <strong>Hospital &amp; Doctor</strong>
                    <span>Verified facilities &amp; clinicians</span>
                  </span>
                </button>
              </div>

              {/* Care Team Inner Toggle */}
              {purpose === "care_team" && (
                <div className="care-team-subtoggle" role="radiogroup" aria-label="Care team role">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={careTeamType === "doctor"}
                    className={`care-team-btn ${careTeamType === "doctor" ? "active" : ""}`}
                    onClick={() => switchCareTeam("doctor")}
                  >
                    <Stethoscope size={15} aria-hidden="true" />
                    <span>{t.auth.doctorTab}</span>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={careTeamType === "hospital"}
                    className={`care-team-btn ${careTeamType === "hospital" ? "active" : ""}`}
                    onClick={() => switchCareTeam("hospital")}
                  >
                    <Building2 size={15} aria-hidden="true" />
                    <span>{t.auth.hospitalTab}</span>
                    {authMode === "signup" && (
                      <ShieldCheck size={13} className="verified-inline-icon" aria-hidden="true" />
                    )}
                  </button>
                </div>
              )}

              {notice && (
                <p className="error-message" role="alert">
                  {notice}
                </p>
              )}

              <button
                type="button"
                className="gsi-material-button"
                onClick={handleGooglePortalClick}
                disabled={isSigningIn || busy}
              >
                <div className="gsi-material-button-state" />
                <div className="gsi-material-button-content-wrapper">
                  <div className="gsi-material-button-icon">
                    <svg
                      version="1.1"
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 48 48"
                      style={{ display: "block" }}
                    >
                      <path
                        fill="#EA4335"
                        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                      />
                      <path
                        fill="#34A853"
                        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                      />
                      <path fill="none" d="M0 0h48v48H0z" />
                    </svg>
                  </div>
                  <span className="gsi-material-button-contents">
                    {isSigningIn
                      ? t.auth.verifying
                      : authMode === "signin"
                      ? `${t.auth.continueGoogle} (${portalName})`
                      : `${t.auth.signUpGoogle} (${portalName})`}
                  </span>
                </div>
              </button>

              <div className="auth-divider">
                <span>{t.auth.orUseEmail.toUpperCase()}</span>
              </div>

              <div className="auth-mode-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMode === "signin"}
                  className={`auth-mode-tab ${authMode === "signin" ? "active" : ""}`}
                  onClick={() => switchAuthMode("signin")}
                >
                  {t.auth.signInTab}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMode === "signup"}
                  className={`auth-mode-tab ${authMode === "signup" ? "active" : ""}`}
                  onClick={() => switchAuthMode("signup")}
                >
                  {t.auth.createAccountTab}
                </button>
              </div>

              {authMode === "signin" ? (
                <form className="login-form" onSubmit={handleSignIn}>
                  <label>
                    {t.auth.emailOrUser}
                    <input
                      autoComplete="username"
                      placeholder={
                        accountType === "patient"
                          ? "you@example.com"
                          : accountType === "doctor"
                          ? "dr.name@clinic.in"
                          : "admin@hospital.in"
                      }
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      required
                    />
                  </label>
                  <label>
                    {t.auth.passwordLabel}
                    <input
                      type="password"
                      autoComplete="current-password"
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                  </label>
                  {formError && (
                    <p className="error-message" role="alert">
                      {formError}
                    </p>
                  )}
                  <button className="primary-button full-width" disabled={busy}>
                    {busy ? t.auth.verifying : `${t.auth.signInSubmit} · ${portalName}`}
                    <ArrowUpRight size={15} />
                  </button>

                  {purpose === "care_team" && (
                    <div className="demo-care-box">
                      <div className="demo-care-head">
                        <ShieldCheck size={14} aria-hidden="true" />
                        <span>Quick Preview Access</span>
                      </div>
                      <p className="demo-care-note">
                        Try the Care Team dashboards directly with one click or the credentials below:
                      </p>
                      <div className="demo-care-actions">
                        <button
                          type="button"
                          className="secondary-button"
                          disabled={busy}
                          onClick={() => void handleDemoCareLogin("doctor")}
                        >
                          <Stethoscope size={14} aria-hidden="true" /> Demo Doctor
                        </button>
                        <button
                          type="button"
                          className="secondary-button"
                          disabled={busy}
                          onClick={() => void handleDemoCareLogin("hospital")}
                        >
                          <Building2 size={14} aria-hidden="true" /> Demo Hospital
                        </button>
                      </div>
                      <div className="demo-care-creds">
                        <div>
                          <b>Doctor:</b> <span>doctor@medicard.in</span> / <span>Doctor@1234</span>
                        </div>
                        <div>
                          <b>Hospital:</b> <span>hospital@medicard.in</span> / <span>Hospital@1234</span>
                        </div>
                      </div>
                    </div>
                  )}
                </form>
              ) : (
                <form className="login-form" onSubmit={handleSignUpStep1}>
                  {accountType === "patient" && (
                    <div className="step-progress-bar compact" aria-label="Signup progress">
                      <div className="step-item active">
                        <span className="step-num">1</span>
                        <span>Account details</span>
                      </div>
                      <div className="step-line" aria-hidden="true" />
                      <div className="step-item">
                        <span className="step-num">2</span>
                        <span>Health survey</span>
                      </div>
                    </div>
                  )}

                  <label>
                    {accountType === "hospital" ? t.auth.hospitalName : t.auth.fullName}
                    <input
                      placeholder={
                        accountType === "patient"
                          ? "Priya Patel"
                          : accountType === "doctor"
                          ? "Dr. Ananya Sharma"
                          : "City Multi-Specialty Hospital"
                      }
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      required
                    />
                  </label>

                  {accountType !== "patient" && (
                    <div className="auth-form-grid">
                      <label>
                        {accountType === "doctor" ? t.auth.specialization : t.auth.facilityType}
                        <select
                          className="ws-select"
                          value={accountType === "doctor" ? specialization : facilityType}
                          onChange={(e) =>
                            accountType === "doctor"
                              ? setSpecialization(e.target.value)
                              : setFacilityType(e.target.value)
                          }
                        >
                          {(accountType === "doctor"
                            ? MEDICAL_SPECIALIZATIONS
                            : HOSPITAL_FACILITY_TYPES
                          ).map((item) => (
                            <option key={item} value={item}>
                              {item}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label>
                        {accountType === "doctor" ? t.auth.licenseNumber : `${t.auth.regNumber} *`}
                        <input
                          placeholder={
                            accountType === "doctor" ? "MCI / NMC-12345" : "NABH / HFR-98765"
                          }
                          value={licenseNumber}
                          onChange={(e) => setLicenseNumber(e.target.value)}
                          required={accountType === "hospital"}
                        />
                      </label>
                    </div>
                  )}

                  <div className="auth-form-grid">
                    <label>
                      {accountType === "hospital" ? t.auth.emergencyPhone : t.auth.phone}
                      <input
                        type="tel"
                        placeholder="+91 98765 43210"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                      />
                    </label>

                    <label>
                      {t.auth.city}
                      <input
                        placeholder="Mumbai / Bengaluru / Delhi"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                      />
                    </label>
                  </div>

                  <label>
                    {t.auth.state}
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
                    {accountType === "hospital" ? "Official Hospital Email *" : t.auth.emailLabel}
                    <input
                      type="email"
                      autoComplete="email"
                      placeholder={
                        accountType === "patient"
                          ? "priya@example.com"
                          : accountType === "doctor"
                          ? "dr.ananya@hospital.in"
                          : "desk@hospital.in"
                      }
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      required
                    />
                  </label>

                  {/* Hospital Verification Code Card */}
                  {accountType === "hospital" && (
                    <div className="hospital-verify-card">
                      <div className="hospital-verify-head">
                        <KeyRound size={15} aria-hidden="true" />
                        <div>
                          <strong>Hospital verification code required</strong>
                          <span>
                            Request a 6-digit code tied to your official email and registration ID, or enter an invite code issued by an existing verified hospital.
                          </span>
                        </div>
                      </div>

                      <div className="hospital-verify-actions">
                        <button
                          type="button"
                          className="secondary-button"
                          onClick={() => void handleRequestHospitalCode()}
                          disabled={otpSending}
                        >
                          {otpSending
                            ? "Sending code…"
                            : secondsLeft > 0
                            ? `Resend code (${formattedTimer})`
                            : "Send verification code"}
                        </button>
                        <button
                          type="button"
                          className="secondary-button"
                          onClick={applyDemoHospitalSignupPreset}
                        >
                          Use Demo Code (MC-HOSP-DEMO26)
                        </button>
                      </div>

                      {otpSentInfo?.delivery === "preview" && otpSentInfo.previewCode && (
                        <div className="hospital-preview-code" role="status">
                          <span>Preview verification code:</span>
                          <strong className="tabular-nums">{otpSentInfo.previewCode}</strong>
                        </div>
                      )}

                      <div className="hospital-code-row">
                        <input
                          placeholder="6-digit code or MC-HOSP-XXXXXX"
                          value={verificationCode}
                          onChange={(e) => setVerificationCode(e.target.value.toUpperCase())}
                          aria-label="Hospital verification code"
                          required
                        />
                        <button
                          type="button"
                          className="secondary-button"
                          onClick={() => void handleVerifyHospitalCode()}
                          disabled={otpChecking || !verificationCode.trim()}
                        >
                          {otpChecking ? "Checking…" : "Verify"}
                        </button>
                      </div>

                      {codeVerifiedMethod && (
                        <p className="hospital-verify-ok" role="status">
                          <CheckCircle2 size={14} aria-hidden="true" />
                          <span>{codeFeedback || "Verification code confirmed."}</span>
                        </p>
                      )}
                      {!codeVerifiedMethod && codeFeedback && (
                        <p className="hospital-verify-note">{codeFeedback}</p>
                      )}
                    </div>
                  )}

                  <div className="auth-form-grid">
                    <label>
                      {t.auth.passwordLabel}
                      <input
                        type="password"
                        autoComplete="new-password"
                        minLength={8}
                        placeholder="Min. 8 characters"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                      />
                    </label>
                    <label>
                      {t.auth.confirmPassword}
                      <input
                        type="password"
                        autoComplete="new-password"
                        minLength={8}
                        placeholder="Repeat password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        required
                      />
                    </label>
                  </div>

                  {formError && (
                    <p className="error-message" role="alert">
                      {formError}
                    </p>
                  )}

                  <button className="primary-button full-width" disabled={busy}>
                    {accountType === "patient" ? (
                      <>
                        Next: Health Survey <ArrowRight size={15} />
                      </>
                    ) : busy ? (
                      t.auth.creatingAccount
                    ) : (
                      <>
                        {`${t.auth.signUpSubmit} · ${portalName}`}
                        <ArrowUpRight size={15} />
                      </>
                    )}
                  </button>
                </form>
              )}

              {authMode === "signin" && purpose === "care_team" && (
                <details className="auth-advanced-details">
                  <summary>
                    <Fingerprint size={13} aria-hidden="true" /> {t.auth.advancedKeyToggle}
                  </summary>
                  <form className="login-form auth-advanced-form" onSubmit={handleCredentialLogin}>
                    <label>
                      {t.auth.identityKeyLabel} ({trustedIssuer})
                      <textarea
                        className="credential-input"
                        placeholder='{"issuer":"trusted-clinic","subject":"doctor","expires_at":...,"signature":"..."}'
                        value={credentialText}
                        onChange={(e) => setCredentialText(e.target.value)}
                        required
                      />
                    </label>
                    <button className="secondary-button full-width" disabled={busy}>
                      {busy ? t.auth.verifying : t.auth.verifySignIn}
                    </button>
                  </form>
                </details>
              )}
            </>
          )}

          <div className="signed-out-offline-row">
            <Link href="/travel-kit" className="secondary-button">
              <ShieldAlert size={14} /> {t.auth.travelerOffline}
            </Link>
            <PWAInstallButton />
          </div>

          <div className="login-foot">
            <LockKeyhole size={13} /> {t.auth.securityNote}
          </div>
        </div>
      </section>
    </main>
  );
}
