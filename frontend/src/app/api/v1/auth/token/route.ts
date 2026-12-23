import { NextRequest, NextResponse } from "next/server";
import { authenticateUser, issueToken } from "@/lib/server/auth";
import { getConfig } from "@/lib/server/config";
import { cassandraWriteEvent, redisSet } from "@/lib/server/polyglot";

export const dynamic = "force-dynamic";

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_FAILURES = 10;
const loginFailures = (() => {
  const g = globalThis as typeof globalThis & { __medicardLoginFailures?: Map<string, number[]> };
  if (!g.__medicardLoginFailures) g.__medicardLoginFailures = new Map();
  return g.__medicardLoginFailures;
})();

function getRateLimitKey(request: NextRequest, username: string): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  return `${forwarded}|${username}`;
}

function isRateLimited(key: string): boolean {
  const now = Date.now();
  const attempts = (loginFailures.get(key) || []).filter((ts) => now - ts < LOGIN_WINDOW_MS);
  loginFailures.set(key, attempts);
  return attempts.length >= LOGIN_MAX_FAILURES;
}

function recordFailure(key: string): void {
  const now = Date.now();
  const attempts = (loginFailures.get(key) || []).filter((ts) => now - ts < LOGIN_WINDOW_MS);
  attempts.push(now);
  loginFailures.set(key, attempts);
}

export async function POST(request: NextRequest) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid credentials." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }

  if (
    !payload ||
    typeof payload !== "object" ||
    Array.isArray(payload) ||
    typeof (payload as Record<string, unknown>).username !== "string" ||
    typeof (payload as Record<string, unknown>).password !== "string"
  ) {
    return NextResponse.json({ error: "Invalid credentials." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }

  const { username, password, accountType } = payload as {
    username: string;
    password: string;
    accountType?: string;
  };
  const cleanUser = username.trim().toLowerCase();
  const limitKey = getRateLimitKey(request, cleanUser);
  if (isRateLimited(limitKey)) {
    return NextResponse.json(
      { error: "Too many failed attempts. Please wait 15 minutes and try again." },
      { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": "900" } }
    );
  }

  const config = getConfig();
  const authResult = authenticateUser(cleanUser, password, config.AUTH_USERS);
  if (!authResult) {
    recordFailure(limitKey);
    return NextResponse.json(
      { error: "Invalid email/username or password." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }
  loginFailures.delete(limitKey);

  const actualType: "doctor" | "hospital" | "patient" =
    authResult.accountType === "hospital"
      ? "hospital"
      : authResult.accountType === "patient"
      ? "patient"
      : "doctor";
  if (
    (accountType === "doctor" || accountType === "hospital" || accountType === "patient") &&
    accountType !== actualType
  ) {
    const label =
      actualType === "hospital"
        ? "Hospital"
        : actualType === "patient"
        ? "Patient"
        : "Doctor";
    return NextResponse.json(
      {
        error: `This account is registered as a ${label}. Please switch to the ${label} sign-in tab.`,
      },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  redisSet(
    `session:profile:${cleanUser}`,
    {
      displayName: authResult.displayName || cleanUser,
      role: authResult.role || "clinician",
      accountType: actualType,
    },
    600
  );

  cassandraWriteEvent({
    partitionKey: "auth-events",
    eventType: "PASSWORD_SIGN_IN",
    actor: cleanUser,
    payload: { role: authResult.role || "clinician", accountType: actualType },
  });

  return NextResponse.json(
    {
      access_token: issueToken(cleanUser, authResult.scopes, config),
      token_type: "Bearer",
      expires_in: config.ACCESS_TOKEN_TTL_SECONDS,
      user: {
        username: cleanUser,
        displayName: authResult.displayName || cleanUser,
        role: authResult.role || "clinician",
        accountType: actualType,
        profile: authResult.profile,
        scopes: authResult.scopes,
      },
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
