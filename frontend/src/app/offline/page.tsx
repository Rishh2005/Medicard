"use client";

import { Phone, RefreshCw, ShieldAlert, WifiOff } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  DESTINATION_EMERGENCIES,
  EMPTY_TRAVELER_CARD,
  TravelerMedicalCard,
} from "@/lib/travelerData";

const CARD_STORAGE_KEY = "medicard:traveler-card:v1";

export default function OfflinePage() {
  const [destCode, setDestCode] = useState("JP");
  const [card, setCard] = useState<TravelerMedicalCard>(EMPTY_TRAVELER_CARD);

  useEffect(() => {
    try {
      const savedDest = window.localStorage.getItem("medicard:dest");
      if (savedDest) setDestCode(savedDest);
      const rawCard = window.localStorage.getItem(CARD_STORAGE_KEY);
      if (rawCard) {
        setCard({ ...EMPTY_TRAVELER_CARD, ...(JSON.parse(rawCard) as Partial<TravelerMedicalCard>) });
      }
    } catch {
      // Ignore storage access failures
    }
  }, []);

  const destination =
    DESTINATION_EMERGENCIES.find((item) => item.code === destCode) ?? DESTINATION_EMERGENCIES[1];

  const hasCardInfo =
    card.fullName || card.bloodType || card.allergies || card.emergencyContactPhone || card.policyNumber;

  return (
    <main className="login-shell login-shell-center">
      <div className="panel offline-fallback-card">
        <div className="panel-heading">
          <div className="icon-tile">
            <WifiOff size={18} />
          </div>
          <div>
            <p className="eyebrow">Offline mode</p>
            <h1>Connection unavailable</h1>
            <p className="muted">
              Cloud sync, Maps, and AI replies pause without signal, but your emergency dial numbers and saved on-device medical card stay ready.
            </p>
          </div>
        </div>

        <div className="engine-summary-strip emergency-strip">
          <a href={`tel:${destination.ambulance}`} className="emergency-dial-cell">
            <b>Ambulance · {destination.country}</b>
            <span className="tabular-nums">
              <Phone size={15} /> {destination.ambulance}
            </span>
          </a>
          <a href={`tel:${destination.police}`} className="emergency-dial-cell">
            <b>Police</b>
            <span className="tabular-nums">
              <Phone size={15} /> {destination.police}
            </span>
          </a>
          <a href={`tel:${destination.fire}`} className="emergency-dial-cell">
            <b>Fire</b>
            <span className="tabular-nums">
              <Phone size={15} /> {destination.fire}
            </span>
          </a>
        </div>

        {hasCardInfo && (
          <div className="ws-form-card">
            <b style={{ fontSize: 13 }}>Saved on-device medical card</b>
            <dl className="modal-details">
              {card.fullName && (
                <div className="modal-detail-row">
                  <dt>Name</dt>
                  <dd>{card.fullName}</dd>
                </div>
              )}
              {card.bloodType && (
                <div className="modal-detail-row">
                  <dt>Blood type</dt>
                  <dd>{card.bloodType}</dd>
                </div>
              )}
              {card.allergies && (
                <div className="modal-detail-row">
                  <dt>Allergies</dt>
                  <dd>{card.allergies}</dd>
                </div>
              )}
              {card.medications && (
                <div className="modal-detail-row">
                  <dt>Medications</dt>
                  <dd>{card.medications}</dd>
                </div>
              )}
              {(card.emergencyContactName || card.emergencyContactPhone) && (
                <div className="modal-detail-row">
                  <dt>Emergency</dt>
                  <dd>
                    {card.emergencyContactName} {card.emergencyContactPhone}
                  </dd>
                </div>
              )}
              {(card.insurerName || card.policyNumber) && (
                <div className="modal-detail-row">
                  <dt>Insurance</dt>
                  <dd>
                    {card.insurerName} {card.policyNumber && `(${card.policyNumber})`}
                  </dd>
                </div>
              )}
            </dl>
          </div>
        )}

        <div className="identity-actions">
          <button
            type="button"
            className="primary-button"
            onClick={() => window.location.reload()}
          >
            <RefreshCw size={14} /> Retry connection
          </button>
          <Link href="/travel-kit" className="secondary-button">
            <ShieldAlert size={14} /> Open Traveler aid
          </Link>
        </div>
      </div>
    </main>
  );
}
