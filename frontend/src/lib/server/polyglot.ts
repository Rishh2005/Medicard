import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getDataDir } from "./config";
import { ensureDbInitialized, getDatabaseStatusSync } from "./db";
import { resetLegacyStore } from "./store";

export type AccountType = "doctor" | "hospital" | "patient";

export interface PatientHealthSurvey {
  ageGroup?: string;
  gender?: string;
  bloodGroup?: string;
  heightCm?: number;
  weightKg?: number;
  allergies?: string;
  conditions?: string[];
  currentMedications?: string;
  smokingStatus?: "never" | "former" | "occasional" | "regular" | "prefer_not";
  exerciseFrequency?: "rarely" | "light" | "moderate" | "active";
  primaryGoal?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  consentGiven?: boolean;
  completedAt?: string;
}

export interface SqlUserProfile {
  accountType: AccountType;
  phone?: string;
  emergencyPhone?: string;
  specialization?: string;
  licenseNumber?: string;
  department?: string;
  facilityName?: string;
  facilityType?: string;
  address?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
  experienceYears?: number;
  consultationFee?: string;
  bedCount?: number;
  icuBeds?: number;
  departments?: string[];
  languagesSpoken?: string[];
  insuranceAccepted?: string;
  shiftHours?: string;
  website?: string;
  bio?: string;
  preferredLanguage?: string;
  hospitalVerified?: boolean;
  verificationMethod?: string;
  onboardingCompleted?: boolean;
  healthSurvey?: PatientHealthSurvey;
}

export interface SqlUserRow {
  id: string;
  username: string;
  displayName: string;
  role: "admin" | "clinician" | "coordinator" | "patient";
  accountType: AccountType;
  profile: SqlUserProfile;
  passwordHash: string;
  scopes: string[];
  createdAt: string;
  updatedAt: string;
}

export interface PublicSqlUser {
  id: string;
  username: string;
  displayName: string;
  role: "admin" | "clinician" | "coordinator" | "patient";
  accountType: AccountType;
  profile: SqlUserProfile;
  scopes: string[];
  createdAt: string;
  updatedAt: string;
}

export interface SqlTransactionRow {
  txId: string;
  idempotencyKey: string;
  tableName: string;
  operation: string;
  actor: string;
  entityRef: string;
  amountOrCount: number;
  status: "committed" | "rolled_back";
  payloadSummary: string;
  createdAt: string;
}

export interface MongoDocumentRow {
  _id: string;
  collection: string;
  title: string;
  tags: string[];
  data: Record<string, unknown>;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface RedisCacheEntry {
  key: string;
  value: unknown;
  expiresAt: number | null;
  createdAt: string;
}

export interface CassandraEventRow {
  partitionKey: string;
  bucketDay: string;
  eventId: string;
  eventType: string;
  actor: string;
  payload: Record<string, unknown>;
  writtenAt: string;
}

export interface ElasticDocument {
  id: string;
  source: "postgres" | "mongodb" | "cassandra" | "neo4j" | "fhir";
  title: string;
  body: string;
  tags: string[];
  createdAt: string;
}

export interface Neo4jNode {
  id: string;
  label: string;
  nodeType: "Clinician" | "PatientRef" | "Workflow" | "Facility" | "Document" | "Queue";
  properties: Record<string, string>;
}

export interface Neo4jRelationship {
  id: string;
  fromId: string;
  relType: string;
  toId: string;
  createdAt: string;
}

interface PolyglotEngineState {
  postgres: {
    users: Map<string, SqlUserRow>;
    transactions: SqlTransactionRow[];
    idempotencyKeys: Set<string>;
  };
  mongodb: {
    documents: MongoDocumentRow[];
  };
  redis: {
    cache: Map<string, RedisCacheEntry>;
    hits: number;
    misses: number;
  };
  cassandra: {
    partitions: Map<string, CassandraEventRow[]>;
    totalWrites: number;
  };
  elasticsearch: {
    docs: Map<string, ElasticDocument>;
    invertedIndex: Map<string, Set<string>>;
  };
  neo4j: {
    nodes: Map<string, Neo4jNode>;
    edges: Neo4jRelationship[];
  };
}

interface PersistedPolyglotSnapshot {
  version: 2;
  postgres: {
    users: SqlUserRow[];
    transactions: SqlTransactionRow[];
    idempotencyKeys: string[];
  };
  mongodb: {
    documents: MongoDocumentRow[];
  };
  redis: {
    cache: RedisCacheEntry[];
    hits: number;
    misses: number;
  };
  cassandra: {
    partitions: Array<[string, CassandraEventRow[]]>;
    totalWrites: number;
  };
  elasticsearch: {
    docs: ElasticDocument[];
  };
  neo4j: {
    nodes: Neo4jNode[];
    edges: Neo4jRelationship[];
  };
}

const globalForPolyglot = globalThis as unknown as {
  __medicardPolyglot?: PolyglotEngineState;
  __medicardPolyglotLoaded?: boolean;
};

function getPolyglotFile(): string {
  return path.join(getDataDir(), "polyglot-store.json");
}

function createEmptyPolyglotState(): PolyglotEngineState {
  return {
    postgres: {
      users: new Map(),
      transactions: [],
      idempotencyKeys: new Set(),
    },
    mongodb: {
      documents: [],
    },
    redis: {
      cache: new Map(),
      hits: 0,
      misses: 0,
    },
    cassandra: {
      partitions: new Map(),
      totalWrites: 0,
    },
    elasticsearch: {
      docs: new Map(),
      invertedIndex: new Map(),
    },
    neo4j: {
      nodes: new Map(),
      edges: [],
    },
  };
}

// Unicode-aware tokenizer supporting English and all 22 Indian scripts (Devanagari, Bengali, Tamil, Telugu, Urdu, etc.)
function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}_-]+/u)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
}

function rebuildInvertedIndex(state: PolyglotEngineState): void {
  state.elasticsearch.invertedIndex.clear();
  for (const doc of Array.from(state.elasticsearch.docs.values())) {
    const tokens = tokenize(`${doc.title} ${doc.body} ${doc.tags.join(" ")} ${doc.source}`);
    for (const tok of tokens) {
      let bucket = state.elasticsearch.invertedIndex.get(tok);
      if (!bucket) {
        bucket = new Set();
        state.elasticsearch.invertedIndex.set(tok, bucket);
      }
      bucket.add(doc.id);
    }
  }
}

function pruneExpiredRedis(state: PolyglotEngineState): void {
  const now = Date.now();
  for (const [k, entry] of Array.from(state.redis.cache.entries())) {
    if (entry.expiresAt !== null && entry.expiresAt <= now) {
      state.redis.cache.delete(k);
    }
  }
}

function loadPolyglotFromDisk(): PolyglotEngineState {
  const filePath = getPolyglotFile();
  try {
    if (!fs.existsSync(filePath)) return createEmptyPolyglotState();
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw) as Partial<PersistedPolyglotSnapshot>;
    const state = createEmptyPolyglotState();

    if (Array.isArray(parsed.postgres?.users)) {
      for (const u of parsed.postgres.users) {
        if (!u?.username) continue;
        const normalized = String(u.username).trim().toLowerCase();
        const acctType: AccountType =
          u.accountType === "hospital"
            ? "hospital"
            : u.accountType === "patient"
            ? "patient"
            : "doctor";
        state.postgres.users.set(normalized, {
          ...u,
          username: normalized,
          accountType: acctType,
          profile: u.profile && typeof u.profile === "object" ? { ...u.profile, accountType: acctType } : { accountType: acctType },
          createdAt: u.createdAt || new Date().toISOString(),
          updatedAt: u.updatedAt || u.createdAt || new Date().toISOString(),
        });
      }
    }
    if (Array.isArray(parsed.postgres?.transactions)) {
      state.postgres.transactions = parsed.postgres.transactions.slice(0, 500);
    }
    if (Array.isArray(parsed.postgres?.idempotencyKeys)) {
      state.postgres.idempotencyKeys = new Set(parsed.postgres.idempotencyKeys.slice(-1000));
    }
    if (Array.isArray(parsed.mongodb?.documents)) {
      state.mongodb.documents = parsed.mongodb.documents.slice(0, 500);
    }
    if (Array.isArray(parsed.redis?.cache)) {
      for (const entry of parsed.redis.cache) {
        if (entry?.key && (entry.expiresAt === null || entry.expiresAt > Date.now())) {
          state.redis.cache.set(entry.key, entry);
        }
      }
      state.redis.hits = Number(parsed.redis?.hits) || 0;
      state.redis.misses = Number(parsed.redis?.misses) || 0;
    }
    if (Array.isArray(parsed.cassandra?.partitions)) {
      for (const [pk, list] of parsed.cassandra.partitions) {
        if (typeof pk === "string" && Array.isArray(list)) {
          state.cassandra.partitions.set(pk, list.slice(0, 500));
        }
      }
      state.cassandra.totalWrites = Number(parsed.cassandra?.totalWrites) || 0;
    }
    if (Array.isArray(parsed.elasticsearch?.docs)) {
      for (const d of parsed.elasticsearch.docs) {
        if (d?.id) state.elasticsearch.docs.set(d.id, d);
      }
      rebuildInvertedIndex(state);
    }
    if (Array.isArray(parsed.neo4j?.nodes)) {
      for (const n of parsed.neo4j.nodes) {
        if (n?.id) state.neo4j.nodes.set(n.id, n);
      }
    }
    if (Array.isArray(parsed.neo4j?.edges)) {
      state.neo4j.edges = parsed.neo4j.edges.slice(0, 500);
    }
    return state;
  } catch {
    return createEmptyPolyglotState();
  }
}

export function persistPolyglot(): void {
  const state = globalForPolyglot.__medicardPolyglot;
  if (!state) return;
  pruneExpiredRedis(state);
  const snapshot: PersistedPolyglotSnapshot = {
    version: 2,
    postgres: {
      users: Array.from(state.postgres.users.values()),
      transactions: state.postgres.transactions.slice(0, 500),
      idempotencyKeys: Array.from(state.postgres.idempotencyKeys).slice(-1000),
    },
    mongodb: {
      documents: state.mongodb.documents.slice(0, 500),
    },
    redis: {
      cache: Array.from(state.redis.cache.values()).slice(0, 500),
      hits: state.redis.hits,
      misses: state.redis.misses,
    },
    cassandra: {
      partitions: Array.from(state.cassandra.partitions.entries()).map(([k, v]) => [k, v.slice(0, 200)]),
      totalWrites: state.cassandra.totalWrites,
    },
    elasticsearch: {
      docs: Array.from(state.elasticsearch.docs.values()).slice(-1000),
    },
    neo4j: {
      nodes: Array.from(state.neo4j.nodes.values()).slice(0, 300),
      edges: state.neo4j.edges.slice(0, 500),
    },
  };
  try {
    const filePath = getPolyglotFile();
    const tmp = `${filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(snapshot), { encoding: "utf8", mode: 0o600 });
    fs.renameSync(tmp, filePath);
  } catch {
    // Ignore read-only filesystem errors
  }
}

function hashDemoPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

function ensureDefaultDemoUsers(state: PolyglotEngineState): void {
  const now = new Date().toISOString();
  let changed = false;

  if (!state.postgres.users.has("doctor@medicard.in")) {
    state.postgres.users.set("doctor@medicard.in", {
      id: "usr_demo_doctor_01",
      username: "doctor@medicard.in",
      displayName: "Dr. Ananya Sharma",
      role: "clinician",
      accountType: "doctor",
      profile: {
        accountType: "doctor",
        phone: "+91 98110 24580",
        specialization: "General Medicine",
        licenseNumber: "NMC-DEL-20419",
        department: "Internal Medicine & Acute Care",
        facilityName: "Apollo Care Hospital",
        city: "New Delhi",
        state: "Delhi",
        country: "India",
        experienceYears: 11,
        consultationFee: "₹700",
        shiftHours: "09:00 AM – 06:00 PM",
        languagesSpoken: ["English", "Hindi", "Punjabi"],
        bio: "Senior physician managing acute triage, chronic care coordination, and multilingual patient consultations.",
        preferredLanguage: "en",
        onboardingCompleted: true,
      },
      passwordHash: hashDemoPassword("Doctor@1234"),
      scopes: ["records:read", "records:write", "clinical:route", "identity:verify"],
      createdAt: now,
      updatedAt: now,
    });
    changed = true;
  }

  if (!state.postgres.users.has("hospital@medicard.in")) {
    state.postgres.users.set("hospital@medicard.in", {
      id: "usr_demo_hospital_01",
      username: "hospital@medicard.in",
      displayName: "Apollo Care Hospital",
      role: "coordinator",
      accountType: "hospital",
      profile: {
        accountType: "hospital",
        emergencyPhone: "+91 11 4000 1080",
        phone: "+91 11 4000 1000",
        facilityName: "Apollo Care Hospital",
        facilityType: "Multi-Specialty Hospital",
        licenseNumber: "NABH-HOSP-88412",
        bedCount: 180,
        icuBeds: 28,
        departments: ["Emergency & Trauma", "Cardiology", "General Medicine", "Pediatrics"],
        languagesSpoken: ["English", "Hindi", "Bengali", "Tamil"],
        insuranceAccepted: "ABHA / PM-JAY, Star Health, HDFC Ergo, ICICI Lombard",
        city: "New Delhi",
        state: "Delhi",
        country: "India",
        hospitalVerified: true,
        verificationMethod: "env_master",
        preferredLanguage: "en",
        onboardingCompleted: true,
      },
      passwordHash: hashDemoPassword("Hospital@1234"),
      scopes: ["records:read", "records:write", "clinical:route", "identity:verify"],
      createdAt: now,
      updatedAt: now,
    });
    changed = true;
  }

  const hasAnyPatient = Array.from(state.postgres.users.values()).some(
    (u) => u.accountType === "patient"
  );
  if (!hasAnyPatient) {
    state.postgres.users.set("aarav@medicard.in", {
      id: "usr_demo_patient_01",
      username: "aarav@medicard.in",
      displayName: "Aarav Verma",
      role: "patient",
      accountType: "patient",
      profile: {
        accountType: "patient",
        phone: "+91 98201 33412",
        emergencyPhone: "+91 98201 99881",
        city: "Mumbai",
        state: "Maharashtra",
        country: "India",
        preferredLanguage: "hi",
        languagesSpoken: ["Hindi", "English", "Marathi"],
        onboardingCompleted: true,
        healthSurvey: {
          ageGroup: "30-44",
          gender: "Male",
          bloodGroup: "O+",
          heightCm: 174,
          weightKg: 72,
          allergies: "Penicillin",
          conditions: ["Hypertension"],
          currentMedications: "Telmisartan 40mg daily",
          smokingStatus: "never",
          exerciseFrequency: "moderate",
          primaryGoal: "Keep blood pressure stable and carry QR emergency info",
          emergencyContactName: "Riya Verma",
          emergencyContactPhone: "+91 98201 99881",
          consentGiven: true,
          completedAt: now,
        },
      },
      passwordHash: hashDemoPassword("Patient@1234"),
      scopes: ["records:read"],
      createdAt: now,
      updatedAt: now,
    });

    state.postgres.users.set("meera@medicard.in", {
      id: "usr_demo_patient_02",
      username: "meera@medicard.in",
      displayName: "Meera Nair",
      role: "patient",
      accountType: "patient",
      profile: {
        accountType: "patient",
        phone: "+91 98450 51209",
        emergencyPhone: "+91 98450 77001",
        city: "Bengaluru",
        state: "Karnataka",
        country: "India",
        preferredLanguage: "ml",
        languagesSpoken: ["Malayalam", "English", "Kannada"],
        onboardingCompleted: true,
        healthSurvey: {
          ageGroup: "45-59",
          gender: "Female",
          bloodGroup: "B+",
          heightCm: 161,
          weightKg: 60,
          allergies: "Sulfa drugs",
          conditions: ["Diabetes", "Asthma"],
          currentMedications: "Metformin 500mg BD, Budesonide inhaler PRN",
          smokingStatus: "never",
          exerciseFrequency: "light",
          primaryGoal: "Track daily medications and share info quickly at OPD",
          emergencyContactName: "Karthik Nair",
          emergencyContactPhone: "+91 98450 77001",
          consentGiven: true,
          completedAt: now,
        },
      },
      passwordHash: hashDemoPassword("Patient@1234"),
      scopes: ["records:read"],
      createdAt: now,
      updatedAt: now,
    });
    changed = true;
  }

  if (changed) {
    globalForPolyglot.__medicardPolyglot = state;
    persistPolyglot();
  }
}

export function getPolyglot(): PolyglotEngineState {
  ensureDbInitialized();
  if (!globalForPolyglot.__medicardPolyglot || !globalForPolyglot.__medicardPolyglotLoaded) {
    const loaded = loadPolyglotFromDisk();
    globalForPolyglot.__medicardPolyglot = loaded;
    globalForPolyglot.__medicardPolyglotLoaded = true;
    ensureDefaultDemoUsers(loaded);
  }
  return globalForPolyglot.__medicardPolyglot;
}

export function resetAllDataStores(includeUsers = false): void {
  const existingUsers = getPolyglot().postgres.users;
  const fresh = createEmptyPolyglotState();
  if (!includeUsers) {
    fresh.postgres.users = existingUsers;
  }
  globalForPolyglot.__medicardPolyglot = fresh;
  globalForPolyglot.__medicardPolyglotLoaded = true;
  persistPolyglot();
  resetLegacyStore();
}

export function toPublicSqlUser(row: SqlUserRow): PublicSqlUser {
  return {
    id: row.id,
    username: row.username,
    displayName: row.displayName,
    role: row.role,
    accountType: row.accountType,
    profile: row.profile,
    scopes: row.scopes,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

// --- Security helper: Block MongoDB $ operator injection and prototype keys ---
export function sanitizeDocumentObject(input: unknown, depth = 0): Record<string, unknown> {
  if (depth > 6) {
    throw new Error("Document nesting depth exceeds limit.");
  }
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Document payload must be a JSON object.");
  }
  const clean: Record<string, unknown> = {};
  for (const [rawKey, val] of Object.entries(input as Record<string, unknown>)) {
    const key = rawKey.trim();
    if (!key || key.startsWith("$") || key === "__proto__" || key === "constructor" || key === "prototype") {
      throw new Error(`Disallowed field key "${rawKey}".`);
    }
    if (Array.isArray(val)) {
      clean[key] = val.slice(0, 50).map((item) => {
        if (item && typeof item === "object" && !Array.isArray(item)) {
          return sanitizeDocumentObject(item, depth + 1);
        }
        return typeof item === "string" ? item.slice(0, 500) : item;
      });
    } else if (val && typeof val === "object") {
      clean[key] = sanitizeDocumentObject(val, depth + 1);
    } else if (typeof val === "string") {
      clean[key] = val.slice(0, 2000);
    } else if (typeof val === "number" || typeof val === "boolean" || val === null) {
      clean[key] = val;
    }
  }
  return clean;
}

// --- 1. PostgreSQL / SQL ACID Transaction Engine ---
export function runSqlTransaction<T>(
  input: {
    idempotencyKey?: string;
    tableName: string;
    operation: string;
    actor: string;
    entityRef: string;
    amountOrCount?: number;
    payloadSummary: string;
  },
  work: () => T
): { tx: SqlTransactionRow; result: T; deduplicated: boolean } {
  const pg = getPolyglot().postgres;
  const idemKey = (input.idempotencyKey || crypto.randomUUID()).trim().slice(0, 128);
  const existing = pg.transactions.find((t) => t.idempotencyKey === idemKey && t.status === "committed");
  if (existing && input.idempotencyKey) {
    throw new Error(`Idempotency conflict: transaction "${idemKey}" already committed.`);
  }

  try {
    const result = work();
    const tx: SqlTransactionRow = {
      txId: `tx_${crypto.randomUUID().slice(0, 12)}`,
      idempotencyKey: idemKey,
      tableName: input.tableName.slice(0, 64),
      operation: input.operation.slice(0, 64),
      actor: input.actor.slice(0, 128),
      entityRef: input.entityRef.slice(0, 128),
      amountOrCount: Number.isFinite(input.amountOrCount) ? Number(input.amountOrCount) : 1,
      status: "committed",
      payloadSummary: input.payloadSummary.slice(0, 280),
      createdAt: new Date().toISOString(),
    };
    pg.idempotencyKeys.add(idemKey);
    pg.transactions.unshift(tx);
    if (pg.transactions.length > 500) pg.transactions.pop();

    indexInElasticsearch({
      id: `pg:${tx.txId}`,
      source: "postgres",
      title: `SQL ${tx.operation}: ${tx.entityRef}`,
      body: `${tx.tableName} ${tx.payloadSummary} actor=${tx.actor}`,
      tags: ["postgres", "sql", tx.tableName, tx.operation],
    });

    persistPolyglot();
    return { tx, result, deduplicated: false };
  } catch (err) {
    const failedTx: SqlTransactionRow = {
      txId: `tx_${crypto.randomUUID().slice(0, 12)}`,
      idempotencyKey: idemKey,
      tableName: input.tableName.slice(0, 64),
      operation: input.operation.slice(0, 64),
      actor: input.actor.slice(0, 128),
      entityRef: input.entityRef.slice(0, 128),
      amountOrCount: 0,
      status: "rolled_back",
      payloadSummary: err instanceof Error ? err.message.slice(0, 240) : "Rolled back",
      createdAt: new Date().toISOString(),
    };
    pg.transactions.unshift(failedTx);
    persistPolyglot();
    throw err;
  }
}

export function registerSqlUser(
  user: Omit<SqlUserRow, "id" | "createdAt" | "updatedAt">
): SqlUserRow {
  const pg = getPolyglot().postgres;
  const normalized = user.username.trim().toLowerCase();
  if (pg.users.has(normalized)) {
    throw new Error("Account username already exists.");
  }
  const now = new Date().toISOString();
  const normalizedType: AccountType =
    user.accountType === "hospital"
      ? "hospital"
      : user.accountType === "patient"
      ? "patient"
      : "doctor";
  const row: SqlUserRow = {
    id: `usr_${crypto.randomUUID().slice(0, 12)}`,
    username: normalized,
    displayName: user.displayName.trim().slice(0, 120) || normalized,
    role: user.role,
    accountType: normalizedType,
    profile: {
      ...user.profile,
      accountType: normalizedType,
    },
    passwordHash: user.passwordHash,
    scopes: user.scopes,
    createdAt: now,
    updatedAt: now,
  };
  pg.users.set(normalized, row);
  persistPolyglot();
  return row;
}

export function updateSqlUserProfile(
  username: string,
  updates: {
    displayName?: string;
    profile?: Partial<SqlUserProfile>;
    accountType?: AccountType;
  }
): SqlUserRow | null {
  const pg = getPolyglot().postgres;
  const normalized = username.trim().toLowerCase();
  const existing = pg.users.get(normalized);
  if (!existing) return null;

  const nextType: AccountType =
    updates.accountType === "hospital" ||
    updates.accountType === "doctor" ||
    updates.accountType === "patient"
      ? updates.accountType
      : existing.accountType;

  const updated: SqlUserRow = {
    ...existing,
    displayName: updates.displayName?.trim().slice(0, 120) || existing.displayName,
    accountType: nextType,
    profile: {
      ...existing.profile,
      ...updates.profile,
      accountType: nextType,
    },
    updatedAt: new Date().toISOString(),
  };
  pg.users.set(normalized, updated);
  persistPolyglot();
  return updated;
}

export function upsertSqlUserFromAuth(input: {
  username: string;
  displayName?: string;
  accountType: AccountType;
  scopes: string[];
  profilePatch?: Partial<SqlUserProfile>;
}): SqlUserRow {
  const pg = getPolyglot().postgres;
  const normalized = input.username.trim().toLowerCase();
  const existing = pg.users.get(normalized);
  const now = new Date().toISOString();

  if (existing) {
    const merged: SqlUserRow = {
      ...existing,
      displayName: input.displayName?.trim().slice(0, 120) || existing.displayName,
      scopes: input.scopes.length > 0 ? input.scopes : existing.scopes,
      profile: {
        ...existing.profile,
        ...input.profilePatch,
        accountType: existing.accountType,
      },
      updatedAt: now,
    };
    pg.users.set(normalized, merged);
    persistPolyglot();
    return merged;
  }

  const role: SqlUserRow["role"] =
    input.accountType === "patient"
      ? "patient"
      : input.accountType === "hospital"
      ? "coordinator"
      : "clinician";

  const created: SqlUserRow = {
    id: `usr_${crypto.randomBytes(6).toString("hex")}`,
    username: normalized,
    displayName: input.displayName?.trim().slice(0, 120) || normalized,
    role,
    accountType: input.accountType,
    profile: {
      country: "India",
      onboardingCompleted: input.accountType !== "patient",
      ...input.profilePatch,
      accountType: input.accountType,
    },
    passwordHash: "",
    scopes: input.scopes,
    createdAt: now,
    updatedAt: now,
  };
  pg.users.set(normalized, created);
  persistPolyglot();
  return created;
}

export function findSqlUser(username: string): SqlUserRow | undefined {
  return getPolyglot().postgres.users.get(username.trim().toLowerCase());
}

export function listPublicSqlUsers(): PublicSqlUser[] {
  return Array.from(getPolyglot().postgres.users.values())
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 50)
    .map(toPublicSqlUser);
}

export function countSqlUsers(): number {
  return getPolyglot().postgres.users.size;
}

export function deleteSqlUser(username: string): boolean {
  const normalized = username.trim().toLowerCase();
  const pg = getPolyglot().postgres;
  if (!pg.users.has(normalized)) return false;
  pg.users.delete(normalized);
  persistPolyglot();
  return true;
}

export interface CareTeamPatientSummary {
  id: string;
  username: string;
  displayName: string;
  createdAt: string;
  updatedAt: string;
  phone?: string;
  emergencyPhone?: string;
  city?: string;
  state?: string;
  country?: string;
  preferredLanguage?: string;
  languagesSpoken?: string[];
  onboardingCompleted?: boolean;
  healthSurvey?: PatientHealthSurvey;
}

export function listPatientsForCareTeam(searchQuery = ""): CareTeamPatientSummary[] {
  const q = searchQuery.trim().toLowerCase();
  return Array.from(getPolyglot().postgres.users.values())
    .filter((row) => row.accountType === "patient")
    .map((row): CareTeamPatientSummary => ({
      id: row.id,
      username: row.username,
      displayName: row.displayName,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      phone: row.profile.phone,
      emergencyPhone: row.profile.emergencyPhone,
      city: row.profile.city,
      state: row.profile.state,
      country: row.profile.country,
      preferredLanguage: row.profile.preferredLanguage,
      languagesSpoken: row.profile.languagesSpoken,
      onboardingCompleted: row.profile.onboardingCompleted,
      healthSurvey: row.profile.healthSurvey,
    }))
    .filter((patient) => {
      if (!q) return true;
      const hay = [
        patient.displayName,
        patient.username,
        patient.city,
        patient.state,
        patient.healthSurvey?.bloodGroup,
        patient.healthSurvey?.allergies,
        patient.healthSurvey?.currentMedications,
        patient.healthSurvey?.ageGroup,
        ...(patient.healthSurvey?.conditions || []),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 200);
}

// --- 2. MongoDB Flexible Document Store ---
export function insertMongoDocument(input: {
  collection: string;
  title: string;
  tags?: string[];
  data: unknown;
  createdBy: string;
}): MongoDocumentRow {
  const cleanData = sanitizeDocumentObject(input.data);
  const cleanCollection = input.collection.trim().replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64) || "clinical_notes";
  const cleanTitle = input.title.trim().slice(0, 160);
  if (!cleanTitle) {
    throw new Error("Document title is required.");
  }
  const cleanTags = (input.tags ?? [])
    .map((t) => t.trim().slice(0, 32))
    .filter(Boolean)
    .slice(0, 12);

  const now = new Date().toISOString();
  const docRow: MongoDocumentRow = {
    _id: crypto.randomBytes(12).toString("hex"),
    collection: cleanCollection,
    title: cleanTitle,
    tags: cleanTags,
    data: cleanData,
    createdBy: input.createdBy.slice(0, 128),
    createdAt: now,
    updatedAt: now,
  };

  getPolyglot().mongodb.documents.unshift(docRow);
  indexInElasticsearch({
    id: `mongo:${docRow._id}`,
    source: "mongodb",
    title: docRow.title,
    body: `${docRow.collection} ${JSON.stringify(cleanData)}`,
    tags: ["mongodb", docRow.collection, ...cleanTags],
  });

  persistPolyglot();
  return docRow;
}

export function deleteMongoDocument(id: string): boolean {
  const state = getPolyglot();
  const idx = state.mongodb.documents.findIndex((d) => d._id === id);
  if (idx === -1) return false;
  state.mongodb.documents.splice(idx, 1);
  state.elasticsearch.docs.delete(`mongo:${id}`);
  rebuildInvertedIndex(state);
  redisInvalidatePrefix("search:");
  persistPolyglot();
  return true;
}

// --- 3. Redis Speed Cache ---
export function redisSet(key: string, value: unknown, ttlSeconds = 120): RedisCacheEntry {
  const cleanKey = key.trim().slice(0, 160);
  if (!cleanKey) throw new Error("Cache key is required.");
  const entry: RedisCacheEntry = {
    key: cleanKey,
    value,
    expiresAt: ttlSeconds > 0 ? Date.now() + ttlSeconds * 1000 : null,
    createdAt: new Date().toISOString(),
  };
  getPolyglot().redis.cache.set(cleanKey, entry);
  persistPolyglot();
  return entry;
}

export function redisGet<T = unknown>(key: string): { hit: boolean; value: T | null } {
  const r = getPolyglot().redis;
  const entry = r.cache.get(key.trim());
  if (!entry) {
    r.misses += 1;
    return { hit: false, value: null };
  }
  if (entry.expiresAt !== null && entry.expiresAt <= Date.now()) {
    r.cache.delete(key.trim());
    r.misses += 1;
    persistPolyglot();
    return { hit: false, value: null };
  }
  r.hits += 1;
  return { hit: true, value: entry.value as T };
}

export function redisDeleteKey(key: string): boolean {
  const removed = getPolyglot().redis.cache.delete(key.trim());
  if (removed) persistPolyglot();
  return removed;
}

export function redisInvalidatePrefix(prefix: string): number {
  const cache = getPolyglot().redis.cache;
  let removed = 0;
  for (const k of Array.from(cache.keys())) {
    if (k.startsWith(prefix)) {
      cache.delete(k);
      removed++;
    }
  }
  if (removed > 0) persistPolyglot();
  return removed;
}

// --- 4. Cassandra Heavy-Write Partitioned Log ---
export function cassandraWriteEvent(input: {
  partitionKey: string;
  eventType: string;
  actor: string;
  payload: Record<string, unknown>;
  indexForSearch?: boolean;
}): CassandraEventRow {
  const cass = getPolyglot().cassandra;
  const cleanPartition = input.partitionKey.trim().replace(/[^a-zA-Z0-9_:-]/g, "_").slice(0, 64) || "events";
  const now = new Date();
  const row: CassandraEventRow = {
    partitionKey: cleanPartition,
    bucketDay: now.toISOString().slice(0, 10),
    eventId: crypto.randomUUID(),
    eventType: input.eventType.trim().slice(0, 64),
    actor: input.actor.trim().slice(0, 128),
    payload: sanitizeDocumentObject(input.payload),
    writtenAt: now.toISOString(),
  };

  const list = cass.partitions.get(cleanPartition) ?? [];
  list.unshift(row);
  if (list.length > 500) list.pop();
  cass.partitions.set(cleanPartition, list);
  cass.totalWrites += 1;

  if (input.indexForSearch) {
    indexInElasticsearch({
      id: `cass:${row.eventId}`,
      source: "cassandra",
      title: `${row.eventType} [${row.partitionKey}]`,
      body: JSON.stringify(row.payload),
      tags: ["cassandra", row.partitionKey, row.eventType],
    });
  }

  persistPolyglot();
  return row;
}

export function cassandraWriteBatch(
  partitionKey: string,
  events: Array<{ eventType: string; actor: string; payload: Record<string, unknown> }>
): CassandraEventRow[] {
  return events.slice(0, 100).map((ev) =>
    cassandraWriteEvent({
      partitionKey,
      eventType: ev.eventType,
      actor: ev.actor,
      payload: ev.payload,
      indexForSearch: false,
    })
  );
}

// --- 5. Elasticsearch Full-Text & Unicode Inverted Index ---
export function indexInElasticsearch(input: Omit<ElasticDocument, "createdAt">): ElasticDocument {
  const es = getPolyglot().elasticsearch;
  const doc: ElasticDocument = {
    ...input,
    title: input.title.slice(0, 200),
    body: input.body.slice(0, 4000),
    tags: input.tags.slice(0, 15),
    createdAt: new Date().toISOString(),
  };
  es.docs.set(doc.id, doc);

  const tokens = tokenize(`${doc.title} ${doc.body} ${doc.tags.join(" ")} ${doc.source}`);
  for (const tok of tokens) {
    let bucket = es.invertedIndex.get(tok);
    if (!bucket) {
      bucket = new Set();
      es.invertedIndex.set(tok, bucket);
    }
    bucket.add(doc.id);
  }

  redisInvalidatePrefix("search:");
  persistPolyglot();
  return doc;
}

export function searchElasticsearch(
  queryText: string,
  sourceFilter?: ElasticDocument["source"] | "all"
): { hits: Array<ElasticDocument & { score: number }>; cached: boolean; tookMs: number } {
  const start = performance.now();
  const q = queryText.trim();
  const filter = sourceFilter || "all";
  const cacheKey = `search:${filter}:${q.toLowerCase()}`;
  const cachedHit = redisGet<Array<ElasticDocument & { score: number }>>(cacheKey);
  if (cachedHit.hit && cachedHit.value) {
    return {
      hits: cachedHit.value,
      cached: true,
      tookMs: Math.max(0.1, Number((performance.now() - start).toFixed(2))),
    };
  }

  const es = getPolyglot().elasticsearch;
  const queryTokens = tokenize(q);
  const scored: Array<ElasticDocument & { score: number }> = [];

  for (const doc of Array.from(es.docs.values())) {
    if (filter !== "all" && doc.source !== filter) continue;
    if (queryTokens.length === 0) {
      scored.push({ ...doc, score: 1 });
      continue;
    }
    const hayTitle = doc.title.toLowerCase();
    const hayBody = doc.body.toLowerCase();
    const hayTags = doc.tags.join(" ").toLowerCase();

    let score = 0;
    for (const qt of queryTokens) {
      if (hayTitle.includes(qt)) score += 4;
      if (hayTags.includes(qt)) score += 3;
      if (hayBody.includes(qt)) score += 1.5;
      if (es.invertedIndex.get(qt)?.has(doc.id)) score += 1;
    }
    if (score > 0) {
      scored.push({ ...doc, score });
    }
  }

  scored.sort((a, b) => b.score - a.score || b.createdAt.localeCompare(a.createdAt));
  const top = scored.slice(0, 40);
  redisSet(cacheKey, top, 45);
  return {
    hits: top,
    cached: false,
    tookMs: Math.max(0.1, Number((performance.now() - start).toFixed(2))),
  };
}

// --- 6. Neo4j Property Graph Relationship Store ---
export function neo4jUpsertRelation(input: {
  fromId: string;
  fromLabel: string;
  fromType: Neo4jNode["nodeType"];
  relType: string;
  toId: string;
  toLabel: string;
  toType: Neo4jNode["nodeType"];
}): { from: Neo4jNode; to: Neo4jNode; edge: Neo4jRelationship } {
  const g = getPolyglot().neo4j;
  const cleanFromId = input.fromId.trim().slice(0, 128);
  const cleanToId = input.toId.trim().slice(0, 128);
  const cleanRel = input.relType.trim().toUpperCase().replace(/[^A-Z0-9_]/g, "_").slice(0, 48) || "RELATED_TO";

  if (!cleanFromId || !cleanToId) {
    throw new Error("Both source and target node IDs are required.");
  }

  const fromNode: Neo4jNode = g.nodes.get(cleanFromId) ?? {
    id: cleanFromId,
    label: input.fromLabel.trim().slice(0, 120) || cleanFromId,
    nodeType: input.fromType,
    properties: {},
  };
  g.nodes.set(cleanFromId, fromNode);

  const toNode: Neo4jNode = g.nodes.get(cleanToId) ?? {
    id: cleanToId,
    label: input.toLabel.trim().slice(0, 120) || cleanToId,
    nodeType: input.toType,
    properties: {},
  };
  g.nodes.set(cleanToId, toNode);

  const existingEdge = g.edges.find(
    (e) => e.fromId === cleanFromId && e.toId === cleanToId && e.relType === cleanRel
  );
  const edge: Neo4jRelationship = existingEdge ?? {
    id: `rel_${crypto.randomUUID().slice(0, 10)}`,
    fromId: cleanFromId,
    relType: cleanRel,
    toId: cleanToId,
    createdAt: new Date().toISOString(),
  };
  if (!existingEdge) {
    g.edges.unshift(edge);
    indexInElasticsearch({
      id: `neo4j:${edge.id}`,
      source: "neo4j",
      title: `(${fromNode.label}) -[:${cleanRel}]-> (${toNode.label})`,
      body: `${fromNode.nodeType} ${fromNode.id} ${cleanRel} ${toNode.nodeType} ${toNode.id}`,
      tags: ["neo4j", "graph", cleanRel.toLowerCase(), fromNode.nodeType.toLowerCase(), toNode.nodeType.toLowerCase()],
    });
  }

  persistPolyglot();
  return { from: fromNode, to: toNode, edge };
}

export function neo4jTraverse(startNodeId: string, maxDepth = 2) {
  const g = getPolyglot().neo4j;
  const cleanStart = startNodeId.trim();
  const visited = new Set<string>();
  const queue: Array<{ id: string; depth: number }> = [{ id: cleanStart, depth: 0 }];
  const nodes: Neo4jNode[] = [];
  const edges: Neo4jRelationship[] = [];

  if (!g.nodes.has(cleanStart)) {
    return { nodes: [], edges: [] };
  }

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (visited.has(current.id)) continue;
    visited.add(current.id);
    const node = g.nodes.get(current.id);
    if (node) nodes.push(node);

    if (current.depth >= maxDepth) continue;
    for (const edge of g.edges) {
      if (edge.fromId === current.id || edge.toId === current.id) {
        edges.push(edge);
        const nextId = edge.fromId === current.id ? edge.toId : edge.fromId;
        if (!visited.has(nextId)) {
          queue.push({ id: nextId, depth: current.depth + 1 });
        }
      }
    }
  }

  return {
    nodes,
    edges: Array.from(new Map(edges.map((e) => [e.id, e])).values()),
  };
}

export function getPolyglotSnapshot() {
  const state = getPolyglot();
  pruneExpiredRedis(state);
  const cassandraList = Array.from(state.cassandra.partitions.values()).flat();
  const adapterHealth = getDatabaseStatusSync();
  return {
    adapterHealth,
    counts: {
      postgresUsers: state.postgres.users.size,
      postgresTransactions: state.postgres.transactions.length,
      mongoDocuments: state.mongodb.documents.length,
      redisKeys: state.redis.cache.size,
      redisHits: state.redis.hits,
      redisMisses: state.redis.misses,
      cassandraEvents: state.cassandra.totalWrites,
      cassandraPartitions: state.cassandra.partitions.size,
      elasticDocuments: state.elasticsearch.docs.size,
      neo4jNodes: state.neo4j.nodes.size,
      neo4jEdges: state.neo4j.edges.length,
    },
    postgresUsers: listPublicSqlUsers(),
    postgresTransactions: state.postgres.transactions.slice(0, 20),
    mongoDocuments: state.mongodb.documents.slice(0, 20),
    redisKeys: Array.from(state.redis.cache.values()).slice(0, 25),
    cassandraEvents: cassandraList.slice(0, 25),
    neo4jNodes: Array.from(state.neo4j.nodes.values()).slice(0, 30),
    neo4jEdges: state.neo4j.edges.slice(0, 40),
  };
}
