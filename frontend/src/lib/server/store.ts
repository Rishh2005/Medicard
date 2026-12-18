import { getConfig } from "./config";
import { encryptJson } from "./crypto";

export interface StoredPatientRecord {
  id: number;
  patientKey: string;
  ciphertext: Buffer;
  nonce: Buffer;
  createdAt: string;
}

export interface StoredAuditEvent {
  version: 1;
  ciphertext: string;
  nonce: string;
}

interface MediCardStore {
  patientRecords: StoredPatientRecord[];
  auditEvents: StoredAuditEvent[];
  nextRecordId: number;
}

const globalForStore = globalThis as unknown as { __medicardStore?: MediCardStore };

export function getStore(): MediCardStore {
  if (!globalForStore.__medicardStore) {
    globalForStore.__medicardStore = {
      patientRecords: [],
      auditEvents: [],
      nextRecordId: 1,
    };
  }
  return globalForStore.__medicardStore;
}

export function resetLegacyStore(): void {
  globalForStore.__medicardStore = {
    patientRecords: [],
    auditEvents: [],
    nextRecordId: 1,
  };
}

export function recordAuditEvent(
  action: string,
  actor: string,
  details: Record<string, unknown>
): void {
  const config = getConfig();
  const store = getStore();
  const encrypted = encryptJson(
    {
      action,
      actor,
      at: new Date().toISOString(),
      ...details,
    },
    config.DATA_ENCRYPTION_KEY
  );
  store.auditEvents.push({
    version: 1,
    ciphertext: encrypted.ciphertext,
    nonce: encrypted.nonce,
  });
}
