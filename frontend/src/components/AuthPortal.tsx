"use client";

import {
  Activity,
  ArrowUpRight,
  Building2,
  Fingerprint,
  Globe2,
  LockKeyhole,
  ShieldAlert,
  Stethoscope,
} from "lucide-react";
import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import {
  type AccountPortalType,
  type AuthAccountSummary,
  getAuthStatus,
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
import { PWAInstallButton } from "./PWAInstallButton";

type AuthMode = "signin" | "signup";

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
  onGoogleSignIn: (accountType: AccountPortalType) => Promise<void>;
  onAccountSuccess: (token: string, user: AuthAccountSummary) => void;
  isSigningIn: boolean;
  notice: string | null;
}) {
  const t = getTranslations(preferredLanguage);
  const [authMode, setAuthMode] = useState<AuthMode>("signin");
  const [accountType, setAccountType] = useState<AccountPortalType>("doctor");
  const [trustedIssuer, setTrustedIssuer] = useState("trusted-clinic");

  // Credentials
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // Role-specific signup fields
  const [fullName, setFullName] = useState("");
  const [specialization, setSpecialization] = useState(MEDICAL_SPECIALIZATIONS[0]);
  const [facilityType, setFacilityType] = useState(HOSPITAL_FACILITY_TYPES[0]);
  const [licenseNumber, setLicenseNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("Maharashtra");

  // Optional verified identity token
  const [credentialText, setCredentialText] = useState("");

  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void getAuthStatus().then((status) => {
      if (status.trustedIssuer) setTrustedIssuer(status.trustedIssuer);
    });
  }, []);

  async function handleSignIn(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setFormError("");
    try {
      const { accessToken, user } = await signInAccount(username, password, accountType);
      onAccountSuccess(accessToken, user);
    } catch (reason) {
      setFormError(reason instanceof Error ? reason.message : "Unable to sign in. Please check your details.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSignUp(event: FormEvent) {
    event.preventDefault();
    setFormError("");
    if (password !== confirmPassword) {
      setFormError(t.auth.passwordMismatch);
      return;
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
      setFormError(reason instanceof Error ? reason.message : "Invalid identity verification token.");
    } finally {
      setBusy(false);
    }
  }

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
              <b>{t.auth.doctorTab} &amp; {t.auth.hospitalTab} Portals</b>
              <span>Dedicated profiles, duty hours, credentials, and team scheduling</span>
            </div>
            <div>
              <b>All 22 Indian Languages</b>
              <span>Native-script medical phrasebook and multilingual clinical guidance</span>
            </div>
            <div>
              <b>Offline Emergency Card</b>
              <span>Works without mobile signal for travelers and first responders</span>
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
          <h1>{authMode === "signin" ? t.auth.signInTitle : t.auth.signUpTitle}</h1>
          <p className="muted">
            {authMode === "signin" ? t.auth.signInSubtitle : t.auth.signUpSubtitle}
          </p>

          {/* Two primary account types: Doctor vs Hospital */}
          <div className="portal-type-grid" role="radiogroup" aria-label="Account portal">
            <button
              type="button"
              role="radio"
              aria-checked={accountType === "doctor"}
              className={`portal-type-card ${accountType === "doctor" ? "active" : ""}`}
              onClick={() => {
                setAccountType("doctor");
                setFormError("");
              }}
            >
              <span className="portal-type-icon" aria-hidden="true">
                <Stethoscope size={18} />
              </span>
              <span className="portal-type-text">
                <strong>{t.auth.doctorTab}</strong>
                <span>{t.auth.doctorDesc}</span>
              </span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={accountType === "hospital"}
              className={`portal-type-card ${accountType === "hospital" ? "active" : ""}`}
              onClick={() => {
                setAccountType("hospital");
                setFormError("");
              }}
            >
              <span className="portal-type-icon" aria-hidden="true">
                <Building2 size={18} />
              </span>
              <span className="portal-type-text">
                <strong>{t.auth.hospitalTab}</strong>
                <span>{t.auth.hospitalDesc}</span>
              </span>
            </button>
          </div>

          {notice && (
            <p className="error-message" role="alert">
              {notice}
            </p>
          )}

          <button
            type="button"
            className="gsi-material-button"
            onClick={() => void onGoogleSignIn(accountType)}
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
                    ? `${t.auth.continueGoogle} (${accountType === "doctor" ? t.auth.doctorTab : t.auth.hospitalTab})`
                    : `${t.auth.signUpGoogle} (${accountType === "doctor" ? t.auth.doctorTab : t.auth.hospitalTab})`}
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
              onClick={() => {
                setAuthMode("signin");
                setFormError("");
              }}
            >
              {t.auth.signInTab}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={authMode === "signup"}
              className={`auth-mode-tab ${authMode === "signup" ? "active" : ""}`}
              onClick={() => {
                setAuthMode("signup");
                setFormError("");
              }}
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
                  placeholder={accountType === "doctor" ? "dr.name@clinic.in" : "admin@hospital.in"}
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
                {busy
                  ? t.auth.verifying
                  : `${t.auth.signInSubmit} · ${accountType === "doctor" ? t.auth.doctorTab : t.auth.hospitalTab}`}
                <ArrowUpRight size={15} />
              </button>
            </form>
          ) : (
            <form className="login-form" onSubmit={handleSignUp}>
              <label>
                {accountType === "doctor" ? t.auth.fullName : t.auth.hospitalName}
                <input
                  placeholder={
                    accountType === "doctor"
                      ? "Dr. Ananya Sharma"
                      : "City Multi-Specialty Hospital"
                  }
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </label>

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
                    {(accountType === "doctor" ? MEDICAL_SPECIALIZATIONS : HOSPITAL_FACILITY_TYPES).map(
                      (item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      )
                    )}
                  </select>
                </label>

                <label>
                  {accountType === "doctor" ? t.auth.licenseNumber : t.auth.regNumber}
                  <input
                    placeholder={accountType === "doctor" ? "MCI / NMC-12345" : "NABH / HFR-98765"}
                    value={licenseNumber}
                    onChange={(e) => setLicenseNumber(e.target.value)}
                  />
                </label>
              </div>

              <div className="auth-form-grid">
                <label>
                  {accountType === "doctor" ? t.auth.phone : t.auth.emergencyPhone}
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
                {t.auth.emailLabel}
                <input
                  autoComplete="email"
                  placeholder={accountType === "doctor" ? "dr.ananya@hospital.in" : "desk@hospital.in"}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                />
              </label>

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
                {busy
                  ? t.auth.creatingAccount
                  : `${t.auth.signUpSubmit} · ${accountType === "doctor" ? t.auth.doctorTab : t.auth.hospitalTab}`}
                <ArrowUpRight size={15} />
              </button>
            </form>
          )}

          {authMode === "signin" && (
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
