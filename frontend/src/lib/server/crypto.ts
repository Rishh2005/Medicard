import crypto from "node:crypto";

export interface EncryptedEnvelope {
  ciphertext: string;
  nonce: string;
}

export interface IdentityCredential {
  issuer: string;
  subject: string;
  expires_at: number;
  signature: string;
}

export interface VerifiedClaims {
  issuer: string;
  subject: string;
  expires_at: number;
}

function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortKeysDeep);
  }
  if (value !== null && typeof value === "object") {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      sorted[key] = sortKeysDeep((value as Record<string, unknown>)[key]);
    }
    return sorted;
  }
  return value;
}

export function canonicalJsonBytes(value: unknown): Buffer {
  return Buffer.from(JSON.stringify(sortKeysDeep(value)), "utf8");
}

export function decodeBase64Url(value: string): Buffer {
  if (typeof value !== "string" || !value) {
    throw new Error("Invalid base64 value");
  }
  if (!/^[A-Za-z0-9\-_]+={0,2}$/.test(value)) {
    throw new Error("Invalid base64 value");
  }
  return Buffer.from(value, "base64url");
}

function decodeKey(value: string): Buffer {
  const decoded = decodeBase64Url(value);
  if (decoded.length !== 32) {
    throw new Error("Encryption key must decode to exactly 32 bytes");
  }
  return decoded;
}

export function encryptJson(
  value: unknown,
  key: string,
  associatedData?: Buffer
): EncryptedEnvelope {
  const nonce = crypto.randomBytes(12);
  const plaintext = canonicalJsonBytes(value);
  const cipher = crypto.createCipheriv("aes-256-gcm", decodeKey(key), nonce);
  if (associatedData) {
    cipher.setAAD(associatedData);
  }
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    ciphertext: Buffer.concat([encrypted, tag]).toString("base64url"),
    nonce: nonce.toString("base64url"),
  };
}

export function decryptJson<T = unknown>(
  envelope: EncryptedEnvelope,
  key: string,
  associatedData?: Buffer
): T {
  const nonce = decodeBase64Url(envelope.nonce);
  const combined = decodeBase64Url(envelope.ciphertext);
  if (nonce.length !== 12 || combined.length < 16) {
    throw new Error("Invalid encrypted envelope");
  }
  const ciphertext = combined.subarray(0, combined.length - 16);
  const tag = combined.subarray(combined.length - 16);
  const decipher = crypto.createDecipheriv("aes-256-gcm", decodeKey(key), nonce);
  if (associatedData) {
    decipher.setAAD(associatedData);
  }
  decipher.setAuthTag(tag);
  const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return JSON.parse(plaintext.toString("utf8")) as T;
}

export function patientPseudonym(patientId: string, key: string): string {
  if (typeof patientId !== "string" || !patientId || patientId.length > 128) {
    throw new Error("Invalid patient identifier");
  }
  return crypto
    .createHmac("sha256", Buffer.from(key, "utf8"))
    .update(Buffer.from(`medicard:patient-id:v1:${patientId}`, "utf8"))
    .digest("hex");
}

const ED25519_SPKI_PREFIX = Buffer.from("302a300506032b6570032100", "hex");

export function verifyIdentityCredential(
  credential: unknown,
  publicKeyB64Url: string,
  trustedIssuer: string
): VerifiedClaims {
  if (!credential || typeof credential !== "object" || Array.isArray(credential)) {
    throw new Error("Invalid credential fields");
  }
  const record = credential as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  if (
    keys.length !== 4 ||
    keys[0] !== "expires_at" ||
    keys[1] !== "issuer" ||
    keys[2] !== "signature" ||
    keys[3] !== "subject"
  ) {
    throw new Error("Invalid credential fields");
  }
  const issuer = record.issuer;
  const subject = record.subject;
  const expiresAt = record.expires_at;
  const signatureB64 = record.signature;

  if (
    issuer !== trustedIssuer ||
    typeof subject !== "string" ||
    !subject ||
    subject.length > 128
  ) {
    throw new Error("Untrusted credential");
  }
  if (
    typeof expiresAt !== "number" ||
    !Number.isInteger(expiresAt) ||
    expiresAt <= Math.floor(Date.now() / 1000)
  ) {
    throw new Error("Expired credential");
  }
  if (typeof signatureB64 !== "string") {
    throw new Error("Invalid credential signature");
  }

  const message = canonicalJsonBytes({ issuer, subject, expires_at: expiresAt });
  try {
    const rawKey = decodeBase64Url(publicKeyB64Url);
    if (rawKey.length !== 32) {
      throw new Error("Invalid public key length");
    }
    const signature = decodeBase64Url(signatureB64);
    const keyObject = crypto.createPublicKey({
      key: Buffer.concat([ED25519_SPKI_PREFIX, rawKey]),
      format: "der",
      type: "spki",
    });
    const ok = crypto.verify(null, message, keyObject, signature);
    if (!ok) {
      throw new Error("Invalid credential signature");
    }
  } catch {
    throw new Error("Invalid credential signature");
  }

  return { issuer, subject, expires_at: expiresAt };
}

export function verifyIdentityEnvelope(
  envelope: unknown,
  encryptionKey: string,
  publicKey: string,
  trustedIssuer: string
): VerifiedClaims {
  if (!envelope || typeof envelope !== "object" || Array.isArray(envelope)) {
    throw new Error("Invalid envelope fields");
  }
  const keys = Object.keys(envelope as Record<string, unknown>).sort();
  if (keys.length !== 2 || keys[0] !== "ciphertext" || keys[1] !== "nonce") {
    throw new Error("Invalid envelope fields");
  }
  const credential = decryptJson(envelope as EncryptedEnvelope, encryptionKey);
  return verifyIdentityCredential(credential, publicKey, trustedIssuer);
}
