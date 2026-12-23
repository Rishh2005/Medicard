import { NextRequest, NextResponse } from "next/server";
import { hashPasswordScrypt, issueToken } from "@/lib/server/auth";
import { getConfig } from "@/lib/server/config";
import {
  AccountType,
  cassandraWriteEvent,
  countSqlUsers,
  neo4jUpsertRelation,
  redisSet,
  registerSqlUser,
  runSqlTransaction,
  SqlUserProfile,
} from "@/lib/server/polyglot";

export const dynamic = "force-dynamic";

const USERNAME_REGEX = /^[a-zA-Z0-9._@-]{3,64}$/;

function cleanStr(val: unknown, maxLen: number): string | undefined {
  if (typeof val !== "string") return undefined;
  const trimmed = val.trim().slice(0, maxLen);
  return trimmed || undefined;
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  const input = (body && typeof body === "object" && !Array.isArray(body) ? body : {}) as Record<
    string,
    unknown
  >;

  const username = typeof input.username === "string" ? input.username.trim().toLowerCase() : "";
  const password = typeof input.password === "string" ? input.password : "";
  const displayName = typeof input.displayName === "string" ? input.displayName.trim().slice(0, 120) : "";
  const accountType: AccountType = input.accountType === "hospital" ? "hospital" : "doctor";
  const requestedRole = typeof input.role === "string" ? input.role.trim().toLowerCase() : "clinician";

  if (!USERNAME_REGEX.test(username)) {
    return NextResponse.json(
      { error: "Enter a valid email or username (3–64 characters using letters, numbers, '.', '_', '@', or '-')." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
  if (password.length < 8 || password.length > 128) {
    return NextResponse.json(
      { error: "Password must be between 8 and 128 characters." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const config = getConfig();
  const isFirstRun = countSqlUsers() + Object.keys(config.AUTH_USERS).length === 0;
  let role: "admin" | "clinician" | "coordinator" = accountType === "hospital" ? "coordinator" : "clinician";
  if (requestedRole === "coordinator") {
    role = "coordinator";
  } else if (requestedRole === "admin" && isFirstRun) {
    role = "admin";
  }

  if (config.AUTH_USERS[username]) {
    return NextResponse.json(
      { error: "An account with this email or username already exists." },
      { status: 409, headers: { "Cache-Control": "no-store" } }
    );
  }

  const scopes =
    role === "admin"
      ? ["records:read", "records:read:full", "records:write", "clinical:route", "identity:verify"]
      : ["records:read", "records:write", "clinical:route", "identity:verify"];

  const rawProfile =
    input.profile && typeof input.profile === "object" && !Array.isArray(input.profile)
      ? (input.profile as Record<string, unknown>)
      : input;

  const profile: SqlUserProfile = {
    accountType,
    phone: cleanStr(rawProfile.phone, 40),
    emergencyPhone: cleanStr(rawProfile.emergencyPhone, 40),
    specialization: cleanStr(rawProfile.specialization, 120),
    licenseNumber: cleanStr(rawProfile.licenseNumber, 80),
    department: cleanStr(rawProfile.department, 120),
    facilityName: cleanStr(rawProfile.facilityName, 160) || (accountType === "hospital" ? displayName || undefined : undefined),
    facilityType: cleanStr(rawProfile.facilityType, 100),
    address: cleanStr(rawProfile.address, 240),
    city: cleanStr(rawProfile.city, 100),
    state: cleanStr(rawProfile.state, 100),
    postalCode: cleanStr(rawProfile.postalCode, 24),
    country: cleanStr(rawProfile.country, 80) || "India",
    preferredLanguage: cleanStr(rawProfile.preferredLanguage, 12),
  };

  const passwordHash = hashPasswordScrypt(password);

  try {
    const { result: userRow } = runSqlTransaction(
      {
        tableName: "users",
        operation: "SIGNUP_ACCOUNT",
        actor: username,
        entityRef: `user:${username}`,
        amountOrCount: 1,
        payloadSummary: `Registered ${accountType} account (${role})`,
      },
      () =>
        registerSqlUser({
          username,
          displayName: displayName || profile.facilityName || username,
          role,
          accountType,
          profile,
          passwordHash,
          scopes,
        })
    );

    redisSet(
      `session:profile:${userRow.username}`,
      {
        displayName: userRow.displayName,
        role: userRow.role,
        accountType: userRow.accountType,
      },
      600
    );

    cassandraWriteEvent({
      partitionKey: "auth-events",
      eventType: "USER_REGISTERED",
      actor: userRow.username,
      payload: { role: userRow.role, accountType: userRow.accountType },
    });

    neo4jUpsertRelation({
      fromId: `${userRow.accountType}:${userRow.username}`,
      fromLabel: userRow.displayName,
      fromType: userRow.accountType === "hospital" ? "Facility" : "Clinician",
      relType: "BELONGS_TO",
      toId: "org:medicard",
      toLabel: "MediCard Network",
      toType: "Facility",
    });

    const accessToken = issueToken(userRow.username, userRow.scopes, config);

    return NextResponse.json(
      {
        access_token: accessToken,
        token_type: "Bearer",
        expires_in: config.ACCESS_TOKEN_TTL_SECONDS,
        user: {
          username: userRow.username,
          displayName: userRow.displayName,
          role: userRow.role,
          accountType: userRow.accountType,
          profile: userRow.profile,
          scopes: userRow.scopes,
        },
      },
      { status: 201, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Registration failed" },
      { status: 409, headers: { "Cache-Control": "no-store" } }
    );
  }
}
