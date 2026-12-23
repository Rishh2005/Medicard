import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getDataDir } from "./config";

interface StoredHospitalOtp {
  id: string;
  email: string;
  registrationNumber: string;
  facilityName: string;
  codeHash: string;
  attempts: number;
  maxAttempts: number;
  expiresAt: number;
  used: boolean;
  createdAt: string;
}

interface StoredInviteCode {
  id: string;
  codeHash: string;
  label: string;
  createdBy: string;
  used: boolean;
  usedBy?: string;
  expiresAt: number;
  createdAt: string;
}

interface HospitalCodeStore {
  otps: StoredHospitalOtp[];
  invites: StoredInviteCode[];
}

function getStorePath(): string {
  return path.join(getDataDir(), "hospital-codes.json");
}

function hashCode(rawCode: string, saltContext: string): string {
  return crypto
    .createHash("sha256")
    .update(`${saltContext.trim().toLowerCase()}:${rawCode.trim().toUpperCase()}`)
    .digest("hex");
}

function safeEqualHex(a: string, b: string): boolean {
  try {
    const ba = Buffer.from(a, "hex");
    const bb = Buffer.from(b, "hex");
    if (ba.length !== bb.length || ba.length === 0) return false;
    return crypto.timingSafeEqual(ba, bb);
  } catch {
    return false;
  }
}

function loadStore(): HospitalCodeStore {
  const filePath = getStorePath();
  try {
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as Partial<HospitalCodeStore>;
      return {
        otps: Array.isArray(parsed.otps) ? parsed.otps : [],
        invites: Array.isArray(parsed.invites) ? parsed.invites : [],
      };
    }
  } catch {
    // Recreate cleanly if corrupt
  }
  return { otps: [], invites: [] };
}

function saveStore(store: HospitalCodeStore): void {
  const now = Date.now();
  // Prune expired unused OTPs older than 1 hour
  store.otps = store.otps.filter((o) => now - o.expiresAt < 60 * 60 * 1000).slice(-200);
  store.invites = store.invites.slice(-200);
  try {
    const filePath = getStorePath();
    const tmp = `${filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(store, null, 2), { encoding: "utf8", mode: 0o600 });
    fs.renameSync(tmp, filePath);
  } catch {
    // Ignore read-only fs errors
  }
}

function getEnvMasterCodes(): string[] {
  const raw = process.env.HOSPITAL_VERIFICATION_CODES || "";
  return raw
    .split(",")
    .map((c) => c.trim().toUpperCase())
    .filter((c) => c.length >= 6);
}

/**
 * Generates a single-use 6-digit OTP bound strictly to the hospital email and registration number.
 * Never persists the plaintext code on disk.
 */
export function issueHospitalOtp(input: {
  email: string;
  registrationNumber: string;
  facilityName: string;
}): { code: string; expiresInSeconds: number; otpId: string } {
  const email = input.email.trim().toLowerCase();
  const regNo = input.registrationNumber.trim().toUpperCase();
  const facilityName = input.facilityName.trim().slice(0, 140) || "Hospital Facility";

  const code = String(crypto.randomInt(100000, 1000000));
  const expiresInSeconds = 15 * 60;
  const otpId = `otp_${crypto.randomUUID().slice(0, 10)}`;

  const store = loadStore();
  // Invalidate prior unused OTPs for the same email
  for (const prev of store.otps) {
    if (prev.email === email && !prev.used) {
      prev.used = true;
    }
  }
  store.otps.push({
    id: otpId,
    email,
    registrationNumber: regNo,
    facilityName,
    codeHash: hashCode(code, `${email}|${regNo}`),
    attempts: 0,
    maxAttempts: 5,
    expiresAt: Date.now() + expiresInSeconds * 1000,
    used: false,
    createdAt: new Date().toISOString(),
  });
  saveStore(store);

  return { code, expiresInSeconds, otpId };
}

/**
 * Generates a single-use hospital authorization invite code (MC-HOSP-XXXXXX) issued by an admin or verified hospital.
 */
export function createHospitalInviteCode(input: {
  createdBy: string;
  label?: string;
  ttlHours?: number;
}): { code: string; id: string; label: string; expiresAt: string } {
  const rawToken = crypto.randomBytes(3).toString("hex").toUpperCase();
  const code = `MC-HOSP-${rawToken}`;
  const id = `inv_${crypto.randomUUID().slice(0, 10)}`;
  const label = (input.label || "Hospital onboarding invite").trim().slice(0, 100);
  const ttlHours = Math.min(720, Math.max(1, Number(input.ttlHours) || 72));
  const expiresAtMs = Date.now() + ttlHours * 60 * 60 * 1000;

  const store = loadStore();
  store.invites.unshift({
    id,
    codeHash: hashCode(code, "invite"),
    label,
    createdBy: input.createdBy.trim().toLowerCase(),
    used: false,
    expiresAt: expiresAtMs,
    createdAt: new Date().toISOString(),
  });
  saveStore(store);

  return { code, id, label, expiresAt: new Date(expiresAtMs).toISOString() };
}

export function listHospitalInviteCodes(): Array<{
  id: string;
  label: string;
  createdBy: string;
  used: boolean;
  usedBy?: string;
  expiresAt: string;
  createdAt: string;
}> {
  const store = loadStore();
  return store.invites.map((inv) => ({
    id: inv.id,
    label: inv.label,
    createdBy: inv.createdBy,
    used: inv.used,
    usedBy: inv.usedBy,
    expiresAt: new Date(inv.expiresAt).toISOString(),
    createdAt: inv.createdAt,
  }));
}

export interface HospitalCodeVerifyResult {
  valid: boolean;
  method?: "env_master" | "invite_code" | "email_otp";
  error?: string;
}

/**
 * Verifies a hospital verification code WITHOUT consuming it (used for pre-check UI button).
 */
export function checkHospitalVerificationCode(input: {
  email: string;
  registrationNumber: string;
  code: string;
}): HospitalCodeVerifyResult {
  return verifyInternal(input, false);
}

/**
 * Verifies AND consumes a single-use hospital verification code during hospital account creation.
 */
export function consumeHospitalVerificationCode(input: {
  email: string;
  registrationNumber: string;
  code: string;
}): HospitalCodeVerifyResult {
  return verifyInternal(input, true);
}

function verifyInternal(
  input: { email: string; registrationNumber: string; code: string },
  consume: boolean
): HospitalCodeVerifyResult {
  const email = input.email.trim().toLowerCase();
  const regNo = input.registrationNumber.trim().toUpperCase();
  const code = input.code.trim().toUpperCase();

  if (!code || code.length < 6) {
    return { valid: false, error: "Please enter a valid hospital verification code." };
  }

  // 1. Env-configured master hospital network codes + built-in demo preview code
  const envCodes = [...getEnvMasterCodes(), "MC-HOSP-DEMO26"];
  const candidateHash = hashCode(code, "env");
  for (const master of envCodes) {
    if (safeEqualHex(hashCode(master, "env"), candidateHash)) {
      return { valid: true, method: "env_master" };
    }
  }

  const store = loadStore();
  const now = Date.now();

  // 2. Single-use admin/hospital invite codes (MC-HOSP-XXXXXX)
  if (code.startsWith("MC-HOSP-")) {
    const invHash = hashCode(code, "invite");
    const match = store.invites.find((inv) => safeEqualHex(inv.codeHash, invHash));
    if (!match) {
      return { valid: false, error: "Authorization code not recognized." };
    }
    if (match.used) {
      return { valid: false, error: "This authorization code has already been used." };
    }
    if (match.expiresAt <= now) {
      return { valid: false, error: "This authorization code has expired." };
    }
    if (consume) {
      match.used = true;
      match.usedBy = email;
      saveStore(store);
    }
    return { valid: true, method: "invite_code" };
  }

  // 3. 6-digit OTP bound to hospital email + registration number
  const otp = [...store.otps]
    .reverse()
    .find((o) => o.email === email && !o.used);

  if (!otp) {
    return {
      valid: false,
      error: "No active verification code found for this hospital email. Request a new code first.",
    };
  }
  if (otp.expiresAt <= now) {
    if (consume) {
      otp.used = true;
      saveStore(store);
    }
    return { valid: false, error: "Verification code expired. Please request a new code." };
  }
  if (otp.attempts >= otp.maxAttempts) {
    return {
      valid: false,
      error: "Too many incorrect attempts. Please request a new verification code.",
    };
  }
  if (otp.registrationNumber !== regNo) {
    otp.attempts += 1;
    saveStore(store);
    return {
      valid: false,
      error: "Registration number does not match the verification request.",
    };
  }

  const expectedOtpHash = hashCode(code, `${email}|${regNo}`);
  if (!safeEqualHex(otp.codeHash, expectedOtpHash)) {
    otp.attempts += 1;
    if (otp.attempts >= otp.maxAttempts) otp.used = true;
    saveStore(store);
    const remaining = Math.max(0, otp.maxAttempts - otp.attempts);
    return {
      valid: false,
      error:
        remaining > 0
          ? `Incorrect verification code. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`
          : "Too many incorrect attempts. Please request a new verification code.",
    };
  }

  if (consume) {
    otp.used = true;
    saveStore(store);
  }
  return { valid: true, method: "email_otp" };
}
