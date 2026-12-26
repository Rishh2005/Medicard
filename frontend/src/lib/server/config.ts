import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export interface AuthUserAccount {
  password_hash: string;
  scopes: string[];
  role?: string;
  accountType?: "doctor" | "hospital" | "patient";
  displayName?: string;
}

export interface MediCardConfig {
  SECRET_KEY: string;
  JWT_ISSUER: string;
  JWT_AUDIENCE: string;
  ACCESS_TOKEN_TTL_SECONDS: number;
  PATIENT_HMAC_KEY: string;
  DATA_ENCRYPTION_KEY: string;
  IDENTITY_PUBLIC_KEY: string;
  IDENTITY_PRIVATE_KEY: string | null;
  IDENTITY_TRUSTED_ISSUER: string;
  AUTH_USERS: Record<string, AuthUserAccount>;
}

const ALLOWED_SCOPES = new Set([
  "records:read",
  "records:read:full",
  "records:write",
  "clinical:route",
  "identity:verify",
]);

interface PersistedDevKeys {
  secretKey: string;
  patientHmacKey: string;
  dataEncryptionKey: string;
  identityPublicKey: string;
  identityPrivateKey: string;
}

export function getDataDir(): string {
  const candidates = [
    path.join(process.cwd(), ".medicard-data"),
    path.join(os.tmpdir(), ".medicard-data"),
  ];
  for (const dir of candidates) {
    try {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
      fs.accessSync(dir, fs.constants.W_OK);
      return dir;
    } catch {
      // Try next writable location
    }
  }
  return candidates[1];
}

function loadOrCreateDevKeys(): PersistedDevKeys {
  const keyFile = path.join(getDataDir(), "runtime-keys.json");
  try {
    if (fs.existsSync(keyFile)) {
      const parsed = JSON.parse(fs.readFileSync(keyFile, "utf8")) as Partial<PersistedDevKeys>;
      if (
        parsed.secretKey &&
        parsed.patientHmacKey &&
        parsed.dataEncryptionKey &&
        parsed.identityPublicKey &&
        parsed.identityPrivateKey
      ) {
        return parsed as PersistedDevKeys;
      }
    }
  } catch {
    // Regenerate safely if unreadable
  }

  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  const spki = publicKey.export({ format: "der", type: "spki" });
  const generated: PersistedDevKeys = {
    secretKey: crypto.randomBytes(48).toString("base64url"),
    patientHmacKey: crypto.randomBytes(48).toString("base64url"),
    dataEncryptionKey: crypto.randomBytes(32).toString("base64url"),
    identityPublicKey: spki.subarray(-32).toString("base64url"),
    identityPrivateKey: privateKey.export({ format: "pem", type: "pkcs8" }).toString(),
  };

  try {
    const tmp = `${keyFile}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(generated, null, 2), { encoding: "utf8", mode: 0o600 });
    fs.renameSync(tmp, keyFile);
  } catch {
    // Keep ephemeral in-memory keys if disk is read-only
  }
  return generated;
}

function parseUsersJson(raw: string | undefined): Record<string, AuthUserAccount> | null {
  if (!raw || !raw.trim()) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const entries = Object.entries(parsed as Record<string, unknown>);
    if (entries.length === 0) return null;
    const result: Record<string, AuthUserAccount> = {};
    for (const [username, account] of entries) {
      if (!username || !account || typeof account !== "object") continue;
      const acct = account as Record<string, unknown>;
      if (
        typeof acct.password_hash === "string" &&
        (acct.password_hash.startsWith("pbkdf2:sha256:") || acct.password_hash.startsWith("scrypt:")) &&
        Array.isArray(acct.scopes) &&
        acct.scopes.length > 0 &&
        acct.scopes.every((s) => typeof s === "string" && ALLOWED_SCOPES.has(s))
      ) {
        result[username.trim().toLowerCase()] = {
          password_hash: acct.password_hash,
          scopes: acct.scopes as string[],
          role: typeof acct.role === "string" ? acct.role : "clinician",
          accountType: acct.accountType === "hospital" ? "hospital" : "doctor",
          displayName: typeof acct.displayName === "string" ? acct.displayName : username,
        };
      }
    }
    return Object.keys(result).length > 0 ? result : null;
  } catch {
    return null;
  }
}

const globalForConfig = globalThis as unknown as { __medicardConfig?: MediCardConfig };

export function getConfig(): MediCardConfig {
  if (globalForConfig.__medicardConfig) {
    return globalForConfig.__medicardConfig;
  }

  const devKeys =
    !process.env.JWT_SECRET ||
    !process.env.PATIENT_HMAC_KEY ||
    !process.env.DATA_ENCRYPTION_KEY ||
    !process.env.IDENTITY_PUBLIC_KEY
      ? loadOrCreateDevKeys()
      : null;

  const secretKey =
    process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 32
      ? process.env.JWT_SECRET
      : devKeys!.secretKey;

  const patientHmacKey =
    process.env.PATIENT_HMAC_KEY && process.env.PATIENT_HMAC_KEY.length >= 32
      ? process.env.PATIENT_HMAC_KEY
      : devKeys!.patientHmacKey;

  const dataEncryptionKey =
    process.env.DATA_ENCRYPTION_KEY && process.env.DATA_ENCRYPTION_KEY.trim().length > 0
      ? process.env.DATA_ENCRYPTION_KEY.trim()
      : devKeys!.dataEncryptionKey;

  let identityPublicKey = process.env.IDENTITY_PUBLIC_KEY?.trim() || "";
  let identityPrivateKey: string | null = process.env.IDENTITY_PRIVATE_KEY?.trim() || null;

  if (!identityPublicKey) {
    identityPublicKey = devKeys!.identityPublicKey;
    identityPrivateKey = devKeys!.identityPrivateKey;
  }

  const parsedTtl = Number.parseInt(process.env.ACCESS_TOKEN_TTL_SECONDS || "2592000", 10);
  const ttl = Number.isFinite(parsedTtl) && parsedTtl >= 60 && parsedTtl <= 31536000 ? parsedTtl : 2592000;

  const envUsers = parseUsersJson(process.env.MEDICARD_AUTH_USERS_JSON);

  const config: MediCardConfig = {
    SECRET_KEY: secretKey,
    JWT_ISSUER: process.env.JWT_ISSUER || "medicard-api",
    JWT_AUDIENCE: process.env.JWT_AUDIENCE || "medicard-clients",
    ACCESS_TOKEN_TTL_SECONDS: ttl,
    PATIENT_HMAC_KEY: patientHmacKey,
    DATA_ENCRYPTION_KEY: dataEncryptionKey,
    IDENTITY_PUBLIC_KEY: identityPublicKey,
    IDENTITY_PRIVATE_KEY: identityPrivateKey,
    IDENTITY_TRUSTED_ISSUER: process.env.IDENTITY_TRUSTED_ISSUER || "trusted-clinic",
    AUTH_USERS: envUsers ?? {},
  };

  globalForConfig.__medicardConfig = config;
  return config;
}
