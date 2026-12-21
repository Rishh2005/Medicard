"use client";

import { Download, Share, X } from "lucide-react";
import { useState } from "react";
import { usePWAInstall } from "@/hooks/usePWAInstall";

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        className={compact ? "pwa-install-btn compact" : "pwa-install-btn"}
        onClick={() => void install()}
        title="Install MediCard for offline access"
      >
        <Download size={13} aria-hidden="true" />
        <span>{compact ? "Install" : "Install for offline use"}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          className={compact ? "pwa-install-btn compact" : "pwa-install-btn"}
          onClick={() => setShowIOSGuide(true)}
          title="Add MediCard to your iPhone or iPad home screen"
        >
          <Share size={13} aria-hidden="true" />
          <span>{compact ? "Install" : "Add to Home Screen"}</span>
        </button>

        {showIOSGuide && (
          <div
            className="modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="Install MediCard on iOS"
            onClick={() => setShowIOSGuide(false)}
          >
            <div className="modal-card" onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <div>
                  <p className="eyebrow">iPhone &amp; iPad</p>
                  <h3>Save MediCard offline</h3>
                </div>
                <button
                  type="button"
                  className="icon-button"
                  aria-label="Close"
                  onClick={() => setShowIOSGuide(false)}
                >
                  <X size={15} />
                </button>
              </div>
              <p className="modal-description">
                Install MediCard to your home screen so emergency numbers, the medical phrasebook, and your saved card open immediately without signal.
              </p>
              <ol className="ios-install-steps">
                <li>
                  Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.
                </li>
                <li>
                  Scroll down and select <strong>Add to Home Screen</strong>.
                </li>
                <li>
                  Tap <strong>Add</strong> to keep MediCard ready offline.
                </li>
              </ol>
              <div className="modal-actions">
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => setShowIOSGuide(false)}
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
