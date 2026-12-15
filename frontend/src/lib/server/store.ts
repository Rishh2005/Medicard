import { getConfig } from "./config";
import { decodeBase64Url, encryptJson, patientPseudonym } from "./crypto";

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

function seedStore(store: MediCardStore): void {
  const config = getConfig();
  const sampleBundles = [
    {
      resourceType: "Bundle",
      type: "collection",
      entry: [
        {
          resource: {
            resourceType: "Patient",
            id: "patient-1",
            name: [{ text: "Jordan Ellis" }],
            gender: "female",
            birthDate: "1986-04-12",
          },
        },
        {
          resource: {
            resourceType: "Observation",
            status: "final",
            code: { text: "Mobility Range Assessment" },
          },
        },
      ],
    },
    {
      resourceType: "Bundle",
      type: "collection",
      entry: [
        {
          resource: {
            resourceType: "Patient",
            id: "patient-42",
            name: [{ text: "Alex Rivera" }],
            gender: "male",
            birthDate: "1979-09-23",
          },
        },
      ],
    },
  ];

  for (const bundle of sampleBundles) {
    const patientResource = bundle.entry[0].resource;
    if (!patientResource.id) continue;
    const patientKey = patientPseudonym(patientResource.id, config.PATIENT_HMAC_KEY);
    const encrypted = encryptJson(
      bundle,
      config.DATA_ENCRYPTION_KEY,
      Buffer.from(patientKey, "utf8")
    );
    store.patientRecords.push({
      id: store.nextRecordId++,
      patientKey,
      ciphertext: decodeBase64Url(encrypted.ciphertext),
      nonce: decodeBase64Url(encrypted.nonce),
      createdAt: new Date().toISOString(),
    });
  }
}

export function getStore(): MediCardStore {
  if (!globalForStore.__medicardStore) {
    const store: MediCardStore = {
      patientRecords: [],
      auditEvents: [],
      nextRecordId: 1,
    };
    seedStore(store);
    globalForStore.__medicardStore = store;
  }
  return globalForStore.__medicardStore;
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
