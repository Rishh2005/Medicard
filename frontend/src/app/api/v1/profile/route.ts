import { NextRequest, NextResponse } from "next/server";
import { verifyBearerScope } from "@/lib/server/auth";
import {
  AccountType,
  cassandraWriteEvent,
  deleteSqlUser,
  findSqlUser,
  PatientHealthSurvey,
  redisSet,
  SqlUserProfile,
  toPublicSqlUser,
  updateSqlUserProfile,
  upsertSqlUserFromAuth,
} from "@/lib/server/polyglot";
import { safeExternalUrl } from "@/lib/safeUrl";

export const dynamic = "force-dynamic";

function cleanStr(val: unknown, maxLen: number): string | undefined {
  if (typeof val !== "string") return undefined;
  const trimmed = val.trim().slice(0, maxLen);
  return trimmed || undefined;
}

function cleanStrArray(val: unknown, maxItems = 20, maxLen = 60): string[] | undefined {
  if (Array.isArray(val)) {
    return val
      .filter((v): v is string => typeof v === "string")
      .map((s) => s.trim().slice(0, maxLen))
      .filter(Boolean)
      .slice(0, maxItems);
  }
  if (typeof val === "string") {
    return val
      .split(",")
      .map((s) => s.trim().slice(0, maxLen))
      .filter(Boolean)
      .slice(0, maxItems);
  }
  return undefined;
}

function cleanNum(val: unknown, min: number, max: number): number | undefined {
  if (val === "" || val === null || val === undefined) return undefined;
  const num = Number(val);
  if (!Number.isFinite(num)) return undefined;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function sanitizeHealthSurvey(raw: unknown): PatientHealthSurvey | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const s = raw as Record<string, unknown>;
  const smokingAllowed = new Set(["never", "former", "occasional", "regular", "prefer_not"]);
  const exerciseAllowed = new Set(["rarely", "light", "moderate", "active"]);

  return {
    ageGroup: cleanStr(s.ageGroup, 32),
    gender: cleanStr(s.gender, 40),
    bloodGroup: cleanStr(s.bloodGroup, 16),
    heightCm: cleanNum(s.heightCm, 30, 260),
    weightKg: cleanNum(s.weightKg, 2, 400),
    allergies: cleanStr(s.allergies, 300),
    conditions: cleanStrArray(s.conditions, 15, 60),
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
    completedAt: cleanStr(s.completedAt, 40) || new Date().toISOString(),
  };
}

export async function GET(request: NextRequest) {
  const { auth, error } = verifyBearerScope(request, "records:read");
  if (error) return error;

  const user = findSqlUser(auth.user);
  if (!user) {
    return NextResponse.json(
      {
        user: null,
        username: auth.user,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  return NextResponse.json(
    {
      user: toPublicSqlUser(user),
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}

export async function PUT(request: NextRequest) {
  const { auth, error } = verifyBearerScope(request, "records:read");
  if (error) return error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload" },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const input = (body && typeof body === "object" && !Array.isArray(body) ? body : {}) as Record<
    string,
    unknown
  >;

  const rawProfile =
    input.profile && typeof input.profile === "object" && !Array.isArray(input.profile)
      ? (input.profile as Record<string, unknown>)
      : input;

  const displayName = cleanStr(input.displayName, 120);

  let targetUser = findSqlUser(auth.user);
  if (!targetUser) {
    // SECURITY: Least-privilege role inference — patients without clinical:route scope cannot escalate.
    const inferredAccountType: AccountType = auth.scopes.includes("clinical:route")
      ? rawProfile.accountType === "hospital"
        ? "hospital"
        : "doctor"
      : "patient";
    targetUser = upsertSqlUserFromAuth({
      username: auth.user,
      displayName: displayName || auth.user,
      accountType: inferredAccountType,
      scopes: auth.scopes.length > 0 ? auth.scopes : ["records:read"],
    });
  }

  // SECURITY: Prevent account-type privilege escalation via profile update.
  // Patients cannot convert themselves to doctor/hospital; unverified accounts cannot self-verify as hospital.
  const accountType: AccountType = targetUser.accountType;

  const rawWebsite = cleanStr(rawProfile.website, 240);
  const website = rawWebsite ? safeExternalUrl(rawWebsite) : undefined;
  const healthSurvey =
    rawProfile.healthSurvey !== undefined
      ? sanitizeHealthSurvey(rawProfile.healthSurvey)
      : targetUser.profile.healthSurvey;

  const profilePatch: Partial<SqlUserProfile> = {
    phone: cleanStr(rawProfile.phone, 40),
    emergencyPhone: cleanStr(rawProfile.emergencyPhone, 40),
    specialization: cleanStr(rawProfile.specialization, 120),
    licenseNumber:
      targetUser.accountType === "hospital" && targetUser.profile.hospitalVerified
        ? targetUser.profile.licenseNumber // Verified hospital registration ID is locked
        : cleanStr(rawProfile.licenseNumber, 80),
    department: cleanStr(rawProfile.department, 120),
    facilityName: cleanStr(rawProfile.facilityName, 160),
    facilityType: cleanStr(rawProfile.facilityType, 100),
    address: cleanStr(rawProfile.address, 240),
    city: cleanStr(rawProfile.city, 100),
    state: cleanStr(rawProfile.state, 100),
    postalCode: cleanStr(rawProfile.postalCode, 24),
    country: cleanStr(rawProfile.country, 80),
    experienceYears: cleanNum(rawProfile.experienceYears, 0, 80),
    consultationFee: cleanStr(rawProfile.consultationFee, 40),
    bedCount: cleanNum(rawProfile.bedCount, 0, 50000),
    icuBeds: cleanNum(rawProfile.icuBeds, 0, 10000),
    departments: cleanStrArray(rawProfile.departments, 25, 60),
    languagesSpoken: cleanStrArray(rawProfile.languagesSpoken, 30, 40),
    insuranceAccepted: cleanStr(rawProfile.insuranceAccepted, 240),
    shiftHours: cleanStr(rawProfile.shiftHours, 120),
    website,
    bio: cleanStr(rawProfile.bio, 600),
    preferredLanguage: cleanStr(rawProfile.preferredLanguage, 12),
    hospitalVerified: Boolean(targetUser.profile.hospitalVerified),
    verificationMethod: targetUser.profile.verificationMethod,
    onboardingCompleted:
      rawProfile.onboardingCompleted !== undefined
        ? Boolean(rawProfile.onboardingCompleted)
        : targetUser.profile.onboardingCompleted,
    healthSurvey,
  };

  const updated = updateSqlUserProfile(auth.user, {
    displayName,
    accountType,
    profile: profilePatch,
  });

  if (!updated) {
    return NextResponse.json(
      { error: "Profile not found." },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }

  redisSet(
    `session:profile:${updated.username}`,
    {
      displayName: updated.displayName,
      role: updated.role,
      accountType: updated.accountType,
      hospitalVerified: Boolean(updated.profile.hospitalVerified),
    },
    600
  );

  cassandraWriteEvent({
    partitionKey: "profile-events",
    eventType: "PROFILE_UPDATED",
    actor: updated.username,
    payload: { accountType: updated.accountType, city: updated.profile.city || "" },
  });

  return NextResponse.json(
    { user: toPublicSqlUser(updated) },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}

export async function DELETE(request: NextRequest) {
  const { auth, error } = verifyBearerScope(request, "records:read");
  if (error) return error;

  const existing = findSqlUser(auth.user);
  if (!existing) {
    return NextResponse.json(
      { deleted: true, message: "No local server account found; cloud session cleared." },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  deleteSqlUser(auth.user);
  cassandraWriteEvent({
    partitionKey: "profile-events",
    eventType: "ACCOUNT_DELETED",
    actor: existing.username,
    payload: { accountType: existing.accountType },
  });

  return NextResponse.json(
    { deleted: true, message: "Your MediCard account has been permanently deleted." },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
