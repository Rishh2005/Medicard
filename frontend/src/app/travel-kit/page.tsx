"use client";

import {
  CheckCircle2,
  Clock,
  Copy,
  Globe,
  Maximize2,
  Phone,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { useMediCard } from "@/components/MediCardProvider";
import {
  type AppLanguage,
  ENGLISH_LANGUAGE,
  INDIAN_LANGUAGES,
  INTL_LANGUAGES,
} from "@/lib/i18n/languages";
import { getTranslations } from "@/lib/i18n/translations";
import {
  DESTINATION_EMERGENCIES,
  EMPTY_TRAVELER_CARD,
  MEDICAL_PHRASEBOOK,
  MedicalPhraseItem,
  SUPPORTED_LANGUAGES,
  TravelerLang,
  TravelerMedicalCard,
} from "@/lib/travelerData";

const CARD_STORAGE_KEY = "medicard:traveler-card:v1";

function formatClock(date: Date, timeZone?: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
      ...(timeZone ? { timeZone } : {}),
    }).format(date);
  } catch {
    return date.toLocaleTimeString();
  }
}

export default function TravelKitPage() {
  const {
    preferredLanguage,
    setPreferredLanguage,
    destinationCountry,
    setDestinationCountry,
    userProfile,
    firebaseUser,
    accountUser,
  } = useMediCard();

  const t = getTranslations(preferredLanguage);
  const [phraseCategory, setPhraseCategory] = useState<string>("All");
  const [phraseLang, setPhraseLang] = useState<TravelerLang>("hi");
  const [fullscreenPhrase, setFullscreenPhrase] = useState<MedicalPhraseItem | null>(null);
  const [copiedText, setCopiedText] = useState("");
  const [now, setNow] = useState<Date>(() => new Date());

  const [card, setCard] = useState<TravelerMedicalCard>(EMPTY_TRAVELER_CARD);
  const [cardSaved, setCardSaved] = useState(false);

  const destination = useMemo(
    () =>
      DESTINATION_EMERGENCIES.find((d) => d.code === destinationCountry) ??
      DESTINATION_EMERGENCIES[0],
    [destinationCountry]
  );

  useEffect(() => {
    setPhraseLang(destination.localPhraseLang);
  }, [destination.localPhraseLang]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(CARD_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<TravelerMedicalCard>;
        setCard({ ...EMPTY_TRAVELER_CARD, ...parsed });
      }
    } catch {
      // Ignore storage access issues
    }
  }, []);

  const filteredPhrases = useMemo(
    () =>
      phraseCategory === "All"
        ? MEDICAL_PHRASEBOOK
        : MEDICAL_PHRASEBOOK.filter((p) => p.category === phraseCategory),
    [phraseCategory]
  );

  async function copyValue(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedText(label);
      window.setTimeout(() => setCopiedText(""), 2200);
    } catch {
      // Ignore clipboard failure
    }
  }

  function handleSaveCard(e: FormEvent) {
    e.preventDefault();
    try {
      window.localStorage.setItem(CARD_STORAGE_KEY, JSON.stringify(card));
      setCardSaved(true);
      window.setTimeout(() => setCardSaved(false), 2400);
    } catch {
      // Ignore storage write failure
    }
  }

  function handleClearCard() {
    setCard(EMPTY_TRAVELER_CARD);
    try {
      window.localStorage.removeItem(CARD_STORAGE_KEY);
    } catch {
      // Ignore
    }
  }

  const savedSurvey = userProfile?.healthSurvey;
  const hasSurveyData = Boolean(
    savedSurvey &&
      (savedSurvey.bloodGroup ||
        savedSurvey.allergies ||
        savedSurvey.currentMedications ||
        savedSurvey.emergencyContactName ||
        savedSurvey.emergencyContactPhone ||
        (savedSurvey.conditions && savedSurvey.conditions.some((c) => c !== "None")))
  );

  function handleImportFromSurvey() {
    if (!savedSurvey) return;
    const displayName =
      accountUser?.displayName || firebaseUser?.displayName || card.fullName;
    const filteredConditions = (savedSurvey.conditions || [])
      .filter((c) => c && c !== "None")
      .join(", ");
    setCard((prev) => ({
      ...prev,
      fullName: displayName || prev.fullName,
      bloodType:
        savedSurvey.bloodGroup && savedSurvey.bloodGroup !== "Unknown"
          ? savedSurvey.bloodGroup
          : prev.bloodType,
      allergies: savedSurvey.allergies || prev.allergies,
      medications: savedSurvey.currentMedications || prev.medications,
      conditions: filteredConditions || prev.conditions,
      emergencyContactName:
        savedSurvey.emergencyContactName || prev.emergencyContactName,
      emergencyContactPhone:
        savedSurvey.emergencyContactPhone || prev.emergencyContactPhone,
    }));
  }

  const emergencySummaryText = [
    `Traveler Medical Summary`,
    card.fullName ? `Name: ${card.fullName}` : "",
    card.homeCountry ? `Home country: ${card.homeCountry}` : "",
    card.passportLast4 ? `Passport (last 4): ****${card.passportLast4}` : "",
    card.bloodType ? `Blood type: ${card.bloodType}` : "",
    card.allergies ? `Allergies: ${card.allergies}` : "",
    card.medications ? `Daily medications: ${card.medications}` : "",
    card.conditions ? `Conditions: ${card.conditions}` : "",
    card.emergencyContactName || card.emergencyContactPhone
      ? `Emergency contact: ${card.emergencyContactName} ${card.emergencyContactPhone}`
      : "",
    card.insurerName || card.policyNumber
      ? `Travel insurance: ${card.insurerName} (${card.policyNumber}) ${card.insurerPhone}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  const activeLangMeta =
    SUPPORTED_LANGUAGES.find((l) => l.code === phraseLang) ?? SUPPORTED_LANGUAGES[0];

  return (
    <div className="workspace-page-stack">
      <div className="welcome-row">
        <div>
          <p className="eyebrow">{t.travel.eyebrow}</p>
          <h1>{t.travel.title}</h1>
          <p className="muted">{t.travel.subtitle}</p>
        </div>
        <Link href="/care-network" className="secondary-button">
          {t.travel.findClinics}
        </Link>
      </div>

      {/* Country, Language & Dual Clock Strip */}
      <article className="panel">
        <div className="traveler-controls-grid">
          <label className="traveler-field">
            <span>{t.travel.destCountry}</span>
            <select
              className="ws-select"
              value={destinationCountry}
              onChange={(e) => setDestinationCountry(e.target.value)}
            >
              {DESTINATION_EMERGENCIES.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.country} ({item.currency})
                </option>
              ))}
            </select>
          </label>

          <label className="traveler-field">
            <span>{t.travel.appLanguage}</span>
            <select
              className="ws-select"
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value as AppLanguage)}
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

          <div className="traveler-clock-block">
            <span className="traveler-clock-label">
              <Clock size={13} /> {destination.country} ({t.travel.localTime})
            </span>
            <b className="tabular-nums">{formatClock(now, destination.timezone)}</b>
          </div>

          <div className="traveler-clock-block">
            <span className="traveler-clock-label">
              <Globe size={13} /> {t.travel.deviceTime}
            </span>
            <b className="tabular-nums">{formatClock(now)}</b>
          </div>
        </div>
      </article>

      {/* Emergency Dial Numbers */}
      <div className="engine-summary-strip emergency-strip">
        <a href={`tel:${destination.ambulance}`} className="emergency-dial-cell">
          <b>{t.travel.ambulance} · {destination.country}</b>
          <span className="tabular-nums">
            <Phone size={15} /> {destination.ambulance}
          </span>
        </a>
        <a href={`tel:${destination.police}`} className="emergency-dial-cell">
          <b>{t.travel.police}</b>
          <span className="tabular-nums">
            <Phone size={15} /> {destination.police}
          </span>
        </a>
        <a href={`tel:${destination.fire}`} className="emergency-dial-cell">
          <b>{t.travel.fire}</b>
          <span className="tabular-nums">
            <Phone size={15} /> {destination.fire}
          </span>
        </a>
        <div className="emergency-dial-cell static-cell">
          <b>{t.travel.helpline}</b>
          <span>{destination.medicalHelpline}</span>
        </div>
        <div className="emergency-dial-cell static-cell">
          <b>{t.travel.currency}</b>
          <span>{destination.currency} · Itemized receipt advised</span>
        </div>
      </div>

      <div className="notice-banner">
        <ShieldCheck size={18} />
        <p>
          <b>{destination.country} · {t.travel.guidanceSuffix}:</b> {destination.notes}
        </p>
      </div>

      <div className="workspace-grid">
        {/* Show-to-Doctor Phrasebook */}
        <article className="panel">
          <div className="panel-heading workspace-hub-header">
            <div>
              <h3>{t.travel.phrasebookTitle}</h3>
              <p>{t.travel.phrasebookSub}</p>
            </div>
            <select
              className="ws-select"
              style={{ width: 175 }}
              aria-label="Local phrase language"
              value={phraseLang}
              onChange={(e) => setPhraseLang(e.target.value as TravelerLang)}
            >
              <option value={ENGLISH_LANGUAGE.code}>English</option>
              <optgroup label="Indian Languages (22)">
                {INDIAN_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.nativeLabel} — {l.label}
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
          </div>

          <div className="chip-row">
            {["All", "Urgent", "Allergies & Meds", "Insurance & Admin"].map((cat) => (
              <button
                key={cat}
                type="button"
                className={`filter-chip ${phraseCategory === cat ? "active" : ""}`}
                onClick={() => setPhraseCategory(cat)}
              >
                {cat}
              </button>
            ))}
          </div>

          <ul className="ws-list phrase-list">
            {filteredPhrases.map((item) => {
              const local = item.translations[phraseLang] ?? item.translations.en;
              return (
                <li key={item.id} className="ws-item phrase-item">
                  <div className="ws-item-head">
                    <b>{item.category}</b>
                    <div className="ws-item-actions" style={{ marginTop: 0 }}>
                      <button
                        type="button"
                        className="text-button"
                        onClick={() => void copyValue(item.id, `${local.text}\n(${item.en})`)}
                      >
                        <Copy size={12} /> {copiedText === item.id ? "Copied" : "Copy"}
                      </button>
                      <button
                        type="button"
                        className="secondary-button"
                        style={{ minHeight: 32, padding: "0 10px", fontSize: 12 }}
                        onClick={() => setFullscreenPhrase(item)}
                      >
                        <Maximize2 size={12} /> Show
                      </button>
                    </div>
                  </div>
                  <div className="phrase-local-text">{local.text}</div>
                  {local.phonetic && <div className="phrase-phonetic">{local.phonetic}</div>}
                  {phraseLang !== "en" && <p className="phrase-en-sub">{item.en}</p>}
                </li>
              );
            })}
          </ul>
        </article>

        {/* Offline Medical & Insurance Card */}
        <article className="panel">
          <div className="panel-heading workspace-hub-header">
            <div>
              <h3>Offline medical &amp; insurance card</h3>
              <p>Saved privately on this device only so it stays accessible without roaming data. Use only the last 4 digits of your passport.</p>
            </div>
            {hasSurveyData && (
              <button
                type="button"
                className="secondary-button"
                onClick={handleImportFromSurvey}
              >
                Import from my Health Survey
              </button>
            )}
          </div>

          <form className="ws-form-card" onSubmit={handleSaveCard}>
            <div className="two-field-row">
              <label className="traveler-field">
                <span>Full name</span>
                <input
                  value={card.fullName}
                  onChange={(e) => setCard((c) => ({ ...c, fullName: e.target.value }))}
                  placeholder="As shown on passport"
                />
              </label>
              <label className="traveler-field">
                <span>Blood type</span>
                <select
                  className="ws-select"
                  value={card.bloodType}
                  onChange={(e) => setCard((c) => ({ ...c, bloodType: e.target.value }))}
                >
                  <option value="">Unknown</option>
                  {["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"].map((bt) => (
                    <option key={bt} value={bt}>
                      {bt}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="two-field-row">
              <label className="traveler-field">
                <span>Home country</span>
                <input
                  value={card.homeCountry}
                  onChange={(e) => setCard((c) => ({ ...c, homeCountry: e.target.value }))}
                  placeholder="e.g., United Kingdom"
                />
              </label>
              <label className="traveler-field">
                <span>Passport (last 4 only)</span>
                <input
                  maxLength={4}
                  value={card.passportLast4}
                  onChange={(e) =>
                    setCard((c) => ({
                      ...c,
                      passportLast4: e.target.value.replace(/[^a-zA-Z0-9]/g, "").slice(0, 4),
                    }))
                  }
                  placeholder="1234"
                />
              </label>
            </div>

            <label className="traveler-field">
              <span>Severe allergies</span>
              <input
                value={card.allergies}
                onChange={(e) => setCard((c) => ({ ...c, allergies: e.target.value }))}
                placeholder="e.g., Penicillin, peanuts (or None)"
              />
            </label>

            <label className="traveler-field">
              <span>Daily medications</span>
              <input
                value={card.medications}
                onChange={(e) => setCard((c) => ({ ...c, medications: e.target.value }))}
                placeholder="List medication name and dosage"
              />
            </label>

            <div className="two-field-row">
              <label className="traveler-field">
                <span>Emergency contact name</span>
                <input
                  value={card.emergencyContactName}
                  onChange={(e) => setCard((c) => ({ ...c, emergencyContactName: e.target.value }))}
                  placeholder="Family member or embassy"
                />
              </label>
              <label className="traveler-field">
                <span>Emergency phone (with +code)</span>
                <input
                  value={card.emergencyContactPhone}
                  onChange={(e) => setCard((c) => ({ ...c, emergencyContactPhone: e.target.value }))}
                  placeholder="+1 555 234 5678"
                />
              </label>
            </div>

            <div className="two-field-row">
              <label className="traveler-field">
                <span>Travel insurer</span>
                <input
                  value={card.insurerName}
                  onChange={(e) => setCard((c) => ({ ...c, insurerName: e.target.value }))}
                  placeholder="Provider name"
                />
              </label>
              <label className="traveler-field">
                <span>Policy number</span>
                <input
                  value={card.policyNumber}
                  onChange={(e) => setCard((c) => ({ ...c, policyNumber: e.target.value }))}
                  placeholder="POL-000000"
                />
              </label>
            </div>

            <label className="traveler-field">
              <span>Insurer 24/7 assistance phone</span>
              <input
                value={card.insurerPhone}
                onChange={(e) => setCard((c) => ({ ...c, insurerPhone: e.target.value }))}
                placeholder="+44 20 0000 0000"
              />
            </label>

            <div className="ws-item-actions" style={{ marginTop: 6 }}>
              <button type="submit" className="primary-button">
                <CheckCircle2 size={14} /> {cardSaved ? "Saved offline" : "Save on device"}
              </button>
              <button
                type="button"
                className="secondary-button"
                disabled={!emergencySummaryText.includes(":")}
                onClick={() => void copyValue("card", emergencySummaryText)}
              >
                <Copy size={13} /> {copiedText === "card" ? "Copied summary" : "Copy summary"}
              </button>
              <button
                type="button"
                className="text-button danger-text"
                onClick={handleClearCard}
              >
                <Trash2 size={13} /> Clear
              </button>
            </div>
          </form>
        </article>
      </div>

      {/* Fullscreen Show-to-Doctor Modal */}
      {fullscreenPhrase && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Show to doctor phrase"
          onClick={() => setFullscreenPhrase(null)}
        >
          <div className="modal-card phrase-fullscreen-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <p className="eyebrow">
                  {activeLangMeta.nativeLabel} · {fullscreenPhrase.category}
                </p>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label="Close"
                onClick={() => setFullscreenPhrase(null)}
              >
                <X size={16} />
              </button>
            </div>
            <div className="phrase-fullscreen-text">
              {(fullscreenPhrase.translations[phraseLang] ?? fullscreenPhrase.translations.en).text}
            </div>
            {(fullscreenPhrase.translations[phraseLang] ?? fullscreenPhrase.translations.en)
              .phonetic && (
              <p className="phrase-phonetic-lg">
                {
                  (fullscreenPhrase.translations[phraseLang] ?? fullscreenPhrase.translations.en)
                    .phonetic
                }
              </p>
            )}
            <p className="muted">{fullscreenPhrase.en}</p>
            <div className="modal-actions">
              <button
                type="button"
                className="primary-button"
                onClick={() => setFullscreenPhrase(null)}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
