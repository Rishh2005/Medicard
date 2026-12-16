"use client";

import { AlertTriangle, X } from "lucide-react";

export interface ConfirmActionRequest {
  title: string;
  description: string;
  details: Array<{ label: string; value: string }>;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => Promise<void>;
}

export function ConfirmActionModal({
  request,
  busy,
  onCancel,
  onConfirm,
}: {
  request: ConfirmActionRequest | null;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!request) return null;

  return (
    <div className="modal-backdrop" role="presentation">
      <div className="modal-card" role="dialog" aria-modal="true" aria-labelledby="confirm-modal-title">
        <div className="modal-header">
          <div className="modal-title-wrap">
            <span className={`modal-icon ${request.destructive ? "danger" : ""}`}>
              <AlertTriangle size={18} />
            </span>
            <div>
              <p className="eyebrow">CONFIRM WORKSPACE ACTION</p>
              <h3 id="confirm-modal-title">{request.title}</h3>
            </div>
          </div>
          <button
            type="button"
            className="icon-button"
            onClick={onCancel}
            disabled={busy}
            aria-label="Close confirmation dialog"
          >
            <X size={16} />
          </button>
        </div>

        <p className="modal-description">{request.description}</p>

        {request.details.length > 0 && (
          <dl className="modal-details">
            {request.details.map((item) => (
              <div key={item.label} className="modal-detail-row">
                <dt>{item.label}</dt>
                <dd>{item.value || "—"}</dd>
              </div>
            ))}
          </dl>
        )}

        <div className="modal-actions">
          <button type="button" className="secondary-button" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button
            type="button"
            className={`primary-button ${request.destructive ? "danger-button" : ""}`}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? "Executing…" : request.confirmLabel || "Confirm & Execute"}
          </button>
        </div>
      </div>
    </div>
  );
}
