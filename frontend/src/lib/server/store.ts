import fs from "node:fs";
import path from "node:path";
import { getConfig, getDataDir } from "./config";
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

interface PersistedClinicalStore {
  patientRecords: Array<{
    id: number;
    patientKey: string;
    ciphertextB64: string;
    nonceB64: string;
    createdAt: string;
  }>;
  auditEvents: StoredAuditEvent[];
  nextRecordId: number;
}

const globalForStore = globalThis as unknown as { __medicardStore?: MediCardStore };

function getStorePath(): string {
  return path.join(getDataDir(), "clinical-store.json");
}

function loadStoreFromDisk(): MediCardStore {
  const filePath = getStorePath();
  try {
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as Partial<PersistedClinicalStore>;
      const patientRecords: StoredPatientRecord[] = Array.isArray(parsed.patientRecords)
        ? parsed.patientRecords.map((r) => ({
            id: Number(r.id) || 1,
            patientKey: String(r.patientKey || ""),
            ciphertext: Buffer.from(String(r.ciphertextB64 || ""), "base64"),
            nonce: Buffer.from(String(r.nonceB64 || ""), "base64"),
            createdAt: String(r.createdAt || new Date().toISOString()),
          }))
        : [];
      const auditEvents: StoredAuditEvent[] = Array.isArray(parsed.auditEvents)
        ? parsed.auditEvents.slice(-500)
        : [];
      const nextRecordId =
        typeof parsed.nextRecordId === "number" && parsed.nextRecordId >= 1
          ? parsed.nextRecordId
          : patientRecords.length + 1;
      return { patientRecords, auditEvents, nextRecordId };
    }
  } catch {
    // Fallback to clean store if corrupt
  }
  return {
    patientRecords: [],
    auditEvents: [],
    nextRecordId: 1,
  };
}

export function persistLegacyStore(): void {
  const store = globalForStore.__medicardStore;
  if (!store) return;
  const serialized: PersistedClinicalStore = {
    patientRecords: store.patientRecords.slice(-500).map((r) => ({
      id: r.id,
      patientKey: r.patientKey,
      ciphertextB64: r.ciphertext.toString("base64"),
      nonceB64: r.nonce.toString("base64"),
      createdAt: r.createdAt,
    })),
    auditEvents: store.auditEvents.slice(-500),
    nextRecordId: store.nextRecordId,
  };
  try {
    const filePath = getStorePath();
    const tmp = `${filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(serialized), { encoding: "utf8", mode: 0o600 });
    fs.renameSync(tmp, filePath);
  } catch {
    // Ignore read-only filesystem errors
  }
}

export function getStore(): MediCardStore {
  if (!globalForStore.__medicardStore) {
    globalForStore.__medicardStore = loadStoreFromDisk();
  }
  return globalForStore.__medicardStore;
}

export function resetLegacyStore(): void {
  globalForStore.__medicardStore = {
    patientRecords: [],
    auditEvents: [],
    nextRecordId: 1,
  };
  persistLegacyStore();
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
  if (store.auditEvents.length > 500) {
    store.auditEvents = store.auditEvents.slice(-500);
  }
  persistLegacyStore();
}
