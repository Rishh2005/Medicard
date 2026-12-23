import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { AuthUserAccount, getConfig, MediCardConfig } from "./config";
import { findSqlUser } from "./polyglot";

export function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export function verifyScryptHash(storedHash: string, password: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const expected = Buffer.from(expectedHex, "hex");
    if (expected.length === 0) return false;
    const derived = crypto.scryptSync(password, salt, expected.length);
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function verifyWerkzeugPbkdf2(storedHash: string, password: string): boolean {
  const parts = storedHash.split("$");
  if (parts.length !== 3) return false;
  const [methodPart, salt, expectedHex] = parts;
  if (!methodPart.startsWith("pbkdf2:sha256")) return false;
  const iterStr = methodPart.split(":")[2];
  const iterations = iterStr ? Number.parseInt(iterStr, 10) : 260000;
  if (!Number.isFinite(iterations) || iterations <= 0 || !salt || !expectedHex) return false;
  try {
    const keyLen = Buffer.from(expectedHex, "hex").length;
    if (keyLen === 0) return false;
    const derived = crypto.pbkdf2Sync(password, salt, iterations, keyLen, "sha256");
    const expected = Buffer.from(expectedHex, "hex");
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function verifyPasswordHash(storedHash: string, password: string): boolean {
  if (storedHash.startsWith("scrypt:")) {
    return verifyScryptHash(storedHash, password);
  }
  return verifyWerkzeugPbkdf2(storedHash, password);
}

export function authenticateUser(
  username: string,
  password: string,
  users: Record<string, AuthUserAccount>
): {
  scopes: string[];
  displayName?: string;
  role?: string;
  accountType?: "doctor" | "hospital" | "patient";
  profile?: Record<string, unknown>;
} | null {
  const sqlUser = findSqlUser(username);
  if (sqlUser) {
    if (!verifyPasswordHash(sqlUser.passwordHash, password)) return null;
    return {
      scopes: sqlUser.scopes,
      displayName: sqlUser.displayName,
      role: sqlUser.role,
      accountType: sqlUser.accountType,
      profile: sqlUser.profile as unknown as Record<string, unknown>,
    };
  }

  const account = users[username];
  if (!account || typeof account.password_hash !== "string") return null;
  if (!verifyPasswordHash(account.password_hash, password)) return null;
  if (!Array.isArray(account.scopes) || !account.scopes.every((s) => typeof s === "string")) {
    return null;
  }
  const acctType =
    account.accountType === "hospital"
      ? "hospital"
      : account.accountType === "patient"
      ? "patient"
      : "doctor";
  return {
    scopes: account.scopes,
    displayName: account.displayName || username,
    role: account.role || (acctType === "patient" ? "patient" : "clinician"),
    accountType: acctType,
    profile: { accountType: acctType },
  };
}

export function issueToken(username: string, scopes: string[], config: MediCardConfig): string {
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({
      sub: username,
      scope: Array.from(new Set(scopes)).sort(),
      iss: config.JWT_ISSUER,
      aud: config.JWT_AUDIENCE,
      iat: now,
      nbf: now,
      exp: now + config.ACCESS_TOKEN_TTL_SECONDS,
    })
  ).toString("base64url");
  const signingInput = `${header}.${payload}`;
  const signature = crypto
    .createHmac("sha256", Buffer.from(config.SECRET_KEY, "utf8"))
    .update(signingInput)
    .digest("base64url");
  return `${signingInput}.${signature}`;
}

export interface AuthContext {
  user: string;
  scopes: string[];
}

export function verifyBearerScope(
  request: NextRequest,
  requiredScope: string
): { auth: AuthContext; error?: never } | { auth?: never; error: NextResponse } {
  const header = request.headers.get("authorization") || "";
  const spaceIdx = header.indexOf(" ");
  const scheme = spaceIdx === -1 ? header : header.slice(0, spaceIdx);
  const token = spaceIdx === -1 ? "" : header.slice(spaceIdx + 1);

  if (scheme.toLowerCase() !== "bearer" || !token) {
    return { error: NextResponse.json({ error: "authentication_required" }, { status: 401 }) };
  }

  const parts = token.split(".");
  if (parts.length !== 3) {
    return { error: NextResponse.json({ error: "invalid_or_expired_token" }, { status: 401 }) };
  }

  const config = getConfig();
  const [headerB64, payloadB64, sigB64] = parts;
  try {
    const expectedSig = crypto
      .createHmac("sha256", Buffer.from(config.SECRET_KEY, "utf8"))
      .update(`${headerB64}.${payloadB64}`)
      .digest();
    const actualSig = Buffer.from(sigB64, "base64url");
    if (expectedSig.length !== actualSig.length || !crypto.timingSafeEqual(expectedSig, actualSig)) {
      return { error: NextResponse.json({ error: "invalid_or_expired_token" }, { status: 401 }) };
    }

    const headerObj = JSON.parse(Buffer.from(headerB64, "base64url").toString("utf8")) as Record<string, unknown>;
    if (headerObj.alg !== "HS256") {
      return { error: NextResponse.json({ error: "invalid_or_expired_token" }, { status: 401 }) };
    }

    const claims = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as Record<string, unknown>;
    const now = Math.floor(Date.now() / 1000);
    if (
      typeof claims.sub !== "string" ||
      typeof claims.exp !== "number" ||
      typeof claims.iat !== "number" ||
      claims.iss !== config.JWT_ISSUER ||
      claims.aud !== config.JWT_AUDIENCE ||
      claims.exp <= now ||
      (typeof claims.nbf === "number" && claims.nbf > now)
    ) {
      return { error: NextResponse.json({ error: "invalid_or_expired_token" }, { status: 401 }) };
    }

    const scopes = claims.scope;
    if (!Array.isArray(scopes) || !scopes.includes(requiredScope)) {
      return { error: NextResponse.json({ error: "insufficient_scope" }, { status: 403 }) };
    }

    return { auth: { user: claims.sub, scopes: scopes as string[] } };
  } catch {
    return { error: NextResponse.json({ error: "invalid_or_expired_token" }, { status: 401 }) };
  }
}

export function verifyTokenClaims(token: string): AuthContext | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  const config = getConfig();
  const [headerB64, payloadB64, sigB64] = parts;
  try {
    const expectedSig = crypto
      .createHmac("sha256", Buffer.from(config.SECRET_KEY, "utf8"))
      .update(`${headerB64}.${payloadB64}`)
      .digest();
    const actualSig = Buffer.from(sigB64, "base64url");
    if (expectedSig.length !== actualSig.length || !crypto.timingSafeEqual(expectedSig, actualSig)) {
      return null;
    }

    const headerObj = JSON.parse(Buffer.from(headerB64, "base64url").toString("utf8")) as Record<string, unknown>;
    if (headerObj.alg !== "HS256") return null;

    const claims = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as Record<string, unknown>;
    const now = Math.floor(Date.now() / 1000);
    if (
      typeof claims.sub !== "string" ||
      typeof claims.exp !== "number" ||
      typeof claims.iat !== "number" ||
      claims.iss !== config.JWT_ISSUER ||
      claims.aud !== config.JWT_AUDIENCE ||
      claims.exp <= now ||
      (typeof claims.nbf === "number" && claims.nbf > now)
    ) {
      return null;
    }

    const scopes = Array.isArray(claims.scope)
      ? claims.scope.filter((s): s is string => typeof s === "string")
      : [];
    return { user: claims.sub, scopes };
  } catch {
    return null;
  }
}

