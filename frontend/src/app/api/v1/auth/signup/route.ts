import { NextRequest, NextResponse } from "next/server";
import { hashPasswordScrypt, issueToken } from "@/lib/server/auth";
import { getConfig } from "@/lib/server/config";
import { consumeHospitalVerificationCode } from "@/lib/server/hospitalCodes";
import {
  AccountType,
  cassandraWriteEvent,
  countSqlUsers,
  insertMongoDocument,
  neo4jUpsertRelation,
  PatientHealthSurvey,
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

function cleanNum(val: unknown, min: number, max: number): number | undefined {
  if (val === "" || val === null || val === undefined) return undefined;
  const n = Number(val);
  if (!Number.isFinite(n)) return undefined;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function sanitizeHealthSurvey(raw: unknown): PatientHealthSurvey | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const s = raw as Record<string, unknown>;
  const smokingAllowed = new Set(["never", "former", "occasional", "regular", "prefer_not"]);
  const exerciseAllowed = new Set(["rarely", "light", "moderate", "active"]);

  const conditions = Array.isArray(s.conditions)
    ? s.conditions
        .filter((c): c is string => typeof c === "string")
        .map((c) => c.trim().slice(0, 60))
        .filter(Boolean)
        .slice(0, 15)
    : undefined;

  return {
    ageGroup: cleanStr(s.ageGroup, 32),
    gender: cleanStr(s.gender, 40),
    bloodGroup: cleanStr(s.bloodGroup, 16),
    heightCm: cleanNum(s.heightCm, 30, 260),
    weightKg: cleanNum(s.weightKg, 2, 400),
    allergies: cleanStr(s.allergies, 300),
    conditions,
    currentMedications: cleanStr(s.currentMedications, 300),
    smokingStatus:
      typeof s.smokingStatus === "string" && smokingAllowed.has(s.smokingStatus)
        ? (s.smokingStatus as PatientHealthSurvey["smokingStatus"])
        : undefined,
    exerciseFrequency:
      typeof s.exerciseFrequency === "string" && exerciseAllowed.has(s.exerciseFrequency)
        ? (s.exerciseFrequency as PatientHealthSurvey["exerciseFrequency"])
        : undefined,
    primaryGoal: cleanStr(s.primaryGoal, 100),
    emergencyContactName: cleanStr(s.emergencyContactName, 120),
    emergencyContactPhone: cleanStr(s.emergencyContactPhone, 40),
    consentGiven: Boolean(s.consentGiven),
    completedAt: new Date().toISOString(),
  };
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request payload." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const input = (body && typeof body === "object" && !Array.isArray(body) ? body : {}) as Record<
    string,
    unknown
  >;

  const username = typeof input.username === "string" ? input.username.trim().toLowerCase() : "";
  const password = typeof input.password === "string" ? input.password : "";
  const displayName = typeof input.displayName === "string" ? input.displayName.trim().slice(0, 120) : "";
  const accountType: AccountType =
    input.accountType === "hospital"
      ? "hospital"
      : input.accountType === "patient"
      ? "patient"
      : "doctor";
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

  const rawProfile =
    input.profile && typeof input.profile === "object" && !Array.isArray(input.profile)
      ? (input.profile as Record<string, unknown>)
      : input;

  const config = getConfig();
  if (config.AUTH_USERS[username]) {
    return NextResponse.json(
      { error: "An account with this email or username already exists." },
      { status: 409, headers: { "Cache-Control": "no-store" } }
    );
  }

  // Enforce Hospital verification code strictly server-side
  let hospitalVerified = false;
  let verificationMethod: string | undefined;
  if (accountType === "hospital") {
    const verificationCode =
      typeof input.verificationCode === "string" ? input.verificationCode.trim() : "";
    const regNo = cleanStr(rawProfile.licenseNumber, 80) || "";
    if (!regNo || regNo.length < 5) {
      return NextResponse.json(
        { error: "Hospital / NABH / HFR registration number (at least 5 characters) is required." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }
    if (!verificationCode) {
      return NextResponse.json(
        { error: "Hospital verification code is required to create a Hospital account." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }
    const check = consumeHospitalVerificationCode({
      email: username,
      registrationNumber: regNo,
      code: verificationCode,
    });
    if (!check.valid) {
      return NextResponse.json(
        { error: check.error || "Invalid hospital verification code." },
        { status: 403, headers: { "Cache-Control": "no-store" } }
      );
    }
    hospitalVerified = true;
    verificationMethod = check.method;
  }

  const isFirstRun = countSqlUsers() + Object.keys(config.AUTH_USERS).length === 0;
  let role: "admin" | "clinician" | "coordinator" | "patient";
  if (accountType === "patient") {
    // Strictly least-privilege: patients can never escalate to staff/admin
    role = "patient";
  } else if (accountType === "hospital") {
    role = "coordinator";
  } else if (requestedRole === "admin" && isFirstRun) {
    role = "admin";
  } else {
    role = "clinician";
  }

  const scopes =
    role === "patient"
      ? ["records:read"]
      : role === "admin"
      ? ["records:read", "records:read:full", "records:write", "clinical:route", "identity:verify"]
      : ["records:read", "records:write", "clinical:route", "identity:verify"];

  const healthSurvey =
    accountType === "patient"
      ? sanitizeHealthSurvey(rawProfile.healthSurvey ?? input.healthSurvey)
      : undefined;

  const profile: SqlUserProfile = {
    accountType,
    phone: cleanStr(rawProfile.phone, 40) || healthSurvey?.emergencyContactPhone,
    emergencyPhone:
      cleanStr(rawProfile.emergencyPhone, 40) || healthSurvey?.emergencyContactPhone,
    specialization: accountType === "doctor" ? cleanStr(rawProfile.specialization, 120) : undefined,
    licenseNumber: accountType !== "patient" ? cleanStr(rawProfile.licenseNumber, 80) : undefined,
    department: accountType === "doctor" ? cleanStr(rawProfile.department, 120) : undefined,
    facilityName:
      accountType === "hospital"
        ? cleanStr(rawProfile.facilityName, 160) || displayName || undefined
        : accountType === "doctor"
        ? cleanStr(rawProfile.facilityName, 160)
        : undefined,
    facilityType: accountType === "hospital" ? cleanStr(rawProfile.facilityType, 100) : undefined,
    address: cleanStr(rawProfile.address, 240),
    city: cleanStr(rawProfile.city, 100),
    state: cleanStr(rawProfile.state, 100),
    postalCode: cleanStr(rawProfile.postalCode, 24),
    country: cleanStr(rawProfile.country, 80) || "India",
    preferredLanguage: cleanStr(rawProfile.preferredLanguage, 12),
    hospitalVerified: accountType === "hospital" ? hospitalVerified : undefined,
    verificationMethod: accountType === "hospital" ? verificationMethod : undefined,
    onboardingCompleted: accountType === "patient" ? Boolean(healthSurvey?.consentGiven) : true,
    healthSurvey,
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
        payloadSummary: `Registered ${accountType} account (${role})${hospitalVerified ? " [verified]" : ""}`,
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

    // Save flexible health survey intake document in MongoDB engine for patients (non-fatal if store unavailable)
    if (accountType === "patient" && healthSurvey) {
      try {
        insertMongoDocument({
          collection: "patient_intake_surveys",
          title: `Health Survey — ${userRow.displayName}`,
          tags: ["patient", "onboarding", "health-survey"],
          data: {
            patientRef: userRow.id,
            ageGroup: healthSurvey.ageGroup || "",
            bloodGroup: healthSurvey.bloodGroup || "",
            conditions: healthSurvey.conditions || [],
            primaryGoal: healthSurvey.primaryGoal || "",
            completedAt: healthSurvey.completedAt || new Date().toISOString(),
          },
          createdBy: userRow.username,
        });
      } catch {
        // Non-blocking audit intake write
      }
    }

    redisSet(
      `session:profile:${userRow.username}`,
      {
        displayName: userRow.displayName,
        role: userRow.role,
        accountType: userRow.accountType,
        hospitalVerified: Boolean(userRow.profile.hospitalVerified),
      },
      600
    );

    cassandraWriteEvent({
      partitionKey: "auth-events",
      eventType: "USER_REGISTERED",
      actor: userRow.username,
      payload: {
        role: userRow.role,
        accountType: userRow.accountType,
        hospitalVerified: Boolean(userRow.profile.hospitalVerified),
      },
    });

    neo4jUpsertRelation({
      fromId: `${userRow.accountType}:${userRow.username}`,
      fromLabel: userRow.displayName,
      fromType:
        userRow.accountType === "hospital"
          ? "Facility"
          : userRow.accountType === "patient"
          ? "PatientRef"
          : "Clinician",
      relType: userRow.accountType === "patient" ? "ENROLLED_WITH" : "BELONGS_TO",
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
