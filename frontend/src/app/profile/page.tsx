"use client";

import {
  Building2,
  CheckCircle2,
  Globe2,
  MapPin,
  Phone,
  Save,
  ShieldCheck,
  Stethoscope,
  UserRound,
} from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { type AccountPortalType } from "@/lib/api";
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

export default function ProfilePage() {
  const {
    firebaseUser,
    accountUser,
    accountType,
    userProfile,
    preferredLanguage,
    setPreferredLanguage,
    saveFullProfile,
  } = useMediCard();

  const t = getTranslations(preferredLanguage);

  const [displayName, setDisplayName] = useState("");
  const [portalType, setPortalType] = useState<AccountPortalType>(accountType);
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
  const [savedBanner, setSavedBanner] = useState("");
  const [errorBanner, setErrorBanner] = useState("");

  useEffect(() => {
    const fallbackName =
      firebaseUser?.displayName ||
      accountUser?.displayName ||
      accountUser?.username ||
      "";
    setDisplayName(fallbackName);
    setPortalType(userProfile?.accountType || accountUser?.accountType || accountType);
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
  }, [firebaseUser, accountUser, userProfile, accountType, preferredLanguage]);

  const emailOrHandle = firebaseUser?.email || accountUser?.username || "";

  const initials =
    (displayName || emailOrHandle || "MC")
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || "")
      .join("") || "MC";

  const completionPercent = useMemo(() => {
    const checks =
      portalType === "doctor"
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
      const parsedExp = experienceYears.trim() === "" ? undefined : Math.max(0, Number(experienceYears));
      const parsedBeds = bedCount.trim() === "" ? undefined : Math.max(0, Number(bedCount));
      const parsedIcu = icuBeds.trim() === "" ? undefined : Math.max(0, Number(icuBeds));

      await saveFullProfile({
        displayName: displayName.trim(),
        accountType: portalType,
        specialization: portalType === "doctor" ? specialization : "",
        licenseNumber: licenseNumber.trim(),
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
            <h2>{displayName || (portalType === "hospital" ? facilityName : "MediCard User")}</h2>
            <span className="profile-role-text">
              {portalType === "doctor" ? (
                <>
                  <Stethoscope size={13} aria-hidden="true" /> {t.status.doctorPortal}
                </>
              ) : (
                <>
                  <Building2 size={13} aria-hidden="true" /> {t.status.hospitalPortal}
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
          <span className="muted-meta">
            <ShieldCheck size={14} aria-hidden="true" />
            {licenseNumber || "Registration not added"}
          </span>
          {(emergencyPhone || phone) && (
            <span className="muted-meta tabular-nums">
              <Phone size={14} aria-hidden="true" />
              {emergencyPhone || phone}
            </span>
          )}
        </div>
      </section>

      <form className="profile-form-stack" onSubmit={handleSubmit}>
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

        {/* 1. Identity & Account Type */}
        <section className="panel profile-section">
          <div className="section-heading">
            <UserRound size={16} aria-hidden="true" />
            <div>
              <h2>{t.profile.accountDetails}</h2>
              <p className="muted">Choose whether this workspace operates as a Doctor or Hospital account.</p>
            </div>
          </div>

          <div className="portal-type-grid profile-type-switcher" role="radiogroup" aria-label={t.profile.accountType}>
            <button
              type="button"
              role="radio"
              aria-checked={portalType === "doctor"}
              className={`portal-type-card ${portalType === "doctor" ? "active" : ""}`}
              onClick={() => setPortalType("doctor")}
            >
              <span className="portal-type-icon" aria-hidden="true">
                <Stethoscope size={17} />
              </span>
              <span className="portal-type-text">
                <strong>{t.auth.doctorTab}</strong>
                <span>{t.auth.doctorDesc}</span>
              </span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={portalType === "hospital"}
              className={`portal-type-card ${portalType === "hospital" ? "active" : ""}`}
              onClick={() => setPortalType("hospital")}
            >
              <span className="portal-type-icon" aria-hidden="true">
                <Building2 size={17} />
              </span>
              <span className="portal-type-text">
                <strong>{t.auth.hospitalTab}</strong>
                <span>{t.auth.hospitalDesc}</span>
              </span>
            </button>
          </div>

          <div className="profile-grid-2">
            <label>
              {portalType === "doctor" ? t.profile.fullName : t.profile.facilityName}
              <input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={portalType === "doctor" ? "Dr. Ananya Sharma" : "Apollo Care Hospital"}
                required
              />
            </label>
            <label>
              {portalType === "doctor" ? t.profile.licenseNumber : t.profile.regNumber}
              <input
                value={licenseNumber}
                onChange={(e) => setLicenseNumber(e.target.value)}
                placeholder={portalType === "doctor" ? "NMC / State Council No." : "NABH / HFR Registry ID"}
              />
            </label>
          </div>
        </section>

        {/* 2. Role-specific Credentials / Facility Details */}
        {portalType === "doctor" ? (
          <section className="panel profile-section">
            <div className="section-heading">
              <Stethoscope size={16} aria-hidden="true" />
              <div>
                <h2>{t.profile.professionalDetails}</h2>
                <p className="muted">Clinical specialty, hospital affiliation, experience, and OPD timings.</p>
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
        ) : (
          <section className="panel profile-section">
            <div className="section-heading">
              <Building2 size={16} aria-hidden="true" />
              <div>
                <h2>{t.profile.facilityDetails}</h2>
                <p className="muted">Capacity, trauma &amp; specialty departments, and accepted cashless insurers.</p>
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
              <p className="muted">Direct contact lines, Indian state/UT address, and official HTTPS website.</p>
            </div>
          </div>

          <div className="profile-grid-2">
            <label>
              {t.profile.phone}
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
              />
            </label>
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
            <label className="span-2">
              {t.profile.website}
              <input
                type="url"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                placeholder="https://hospital.example.in"
              />
            </label>
            <label className="span-2">
              {t.profile.bio}
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder={
                  portalType === "doctor"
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
              <p className="muted">Choose your default workspace language and the languages spoken at your desk or practice.</p>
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
            <span className="field-label">{t.profile.languagesSpoken} ({languagesSpoken.length})</span>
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
    </div>
  );
}
