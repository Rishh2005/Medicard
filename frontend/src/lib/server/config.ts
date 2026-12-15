import crypto from "node:crypto";

export interface AuthUserAccount {
  password_hash: string;
  scopes: string[];
}

export interface MediCardConfig {
  SECRET_KEY: string;
  JWT_ISSUER: string;
  JWT_AUDIENCE: string;
  ACCESS_TOKEN_TTL_SECONDS: number;
  PATIENT_HMAC_KEY: string;
  DATA_ENCRYPTION_KEY: string;
  IDENTITY_PUBLIC_KEY: string;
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

function createPbkdf2Hash(password: string, iterations = 100000): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.pbkdf2Sync(password, salt, iterations, 32, "sha256").toString("hex");
  return `pbkdf2:sha256:${iterations}$${salt}$${derived}`;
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
        acct.password_hash.startsWith("pbkdf2:sha256:") &&
        Array.isArray(acct.scopes) &&
        acct.scopes.length > 0 &&
        acct.scopes.every((s) => typeof s === "string" && ALLOWED_SCOPES.has(s))
      ) {
        result[username] = {
          password_hash: acct.password_hash,
          scopes: acct.scopes as string[],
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

  const secretKey =
    process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 32
      ? process.env.JWT_SECRET
      : crypto.randomBytes(48).toString("base64url");

  const patientHmacKey =
    process.env.PATIENT_HMAC_KEY && process.env.PATIENT_HMAC_KEY.length >= 32
      ? process.env.PATIENT_HMAC_KEY
      : crypto.randomBytes(48).toString("base64url");

  const dataEncryptionKey =
    process.env.DATA_ENCRYPTION_KEY && process.env.DATA_ENCRYPTION_KEY.trim().length > 0
      ? process.env.DATA_ENCRYPTION_KEY.trim()
      : crypto.randomBytes(32).toString("base64url");

  let identityPublicKey = process.env.IDENTITY_PUBLIC_KEY?.trim() || "";
  if (!identityPublicKey) {
    const { publicKey } = crypto.generateKeyPairSync("ed25519");
    const spki = publicKey.export({ format: "der", type: "spki" });
    identityPublicKey = spki.subarray(-32).toString("base64url");
  }

  const parsedTtl = Number.parseInt(process.env.ACCESS_TOKEN_TTL_SECONDS || "900", 10);
  const ttl = Number.isFinite(parsedTtl) && parsedTtl >= 60 && parsedTtl <= 3600 ? parsedTtl : 900;

  const envUsers = parseUsersJson(process.env.MEDICARD_AUTH_USERS_JSON);
  const authUsers: Record<string, AuthUserAccount> = envUsers ?? {
    clinician: {
      password_hash: createPbkdf2Hash("medicard-demo"),
      scopes: ["records:read", "records:write", "clinical:route", "identity:verify"],
    },
    admin: {
      password_hash: createPbkdf2Hash("medicard-admin"),
      scopes: ["records:read", "records:read:full", "records:write", "clinical:route", "identity:verify"],
    },
  };

  const config: MediCardConfig = {
    SECRET_KEY: secretKey,
    JWT_ISSUER: process.env.JWT_ISSUER || "medicard-api",
    JWT_AUDIENCE: process.env.JWT_AUDIENCE || "medicard-clients",
    ACCESS_TOKEN_TTL_SECONDS: ttl,
    PATIENT_HMAC_KEY: patientHmacKey,
    DATA_ENCRYPTION_KEY: dataEncryptionKey,
    IDENTITY_PUBLIC_KEY: identityPublicKey,
    IDENTITY_TRUSTED_ISSUER: process.env.IDENTITY_TRUSTED_ISSUER || "trusted-clinic",
    AUTH_USERS: authUsers,
  };

  globalForConfig.__medicardConfig = config;
  return config;
}
