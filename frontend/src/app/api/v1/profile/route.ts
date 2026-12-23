import { NextRequest, NextResponse } from "next/server";
import { verifyBearerScope } from "@/lib/server/auth";
import {
  AccountType,
  cassandraWriteEvent,
  findSqlUser,
  redisSet,
  SqlUserProfile,
  toPublicSqlUser,
  updateSqlUserProfile,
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

export async function GET(request: NextRequest) {
  const { auth, error } = verifyBearerScope(request, "records:read");
  if (error) return error;

  const user = findSqlUser(auth.user);
  if (!user) {
    return NextResponse.json(
      {
        profile: null,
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
  const accountType: AccountType | undefined =
    input.accountType === "hospital"
      ? "hospital"
      : input.accountType === "doctor"
      ? "doctor"
      : undefined;

  const rawWebsite = cleanStr(rawProfile.website, 240);
  const website = rawWebsite ? safeExternalUrl(rawWebsite) : undefined;

  const profilePatch: Partial<SqlUserProfile> = {
    phone: cleanStr(rawProfile.phone, 40),
    emergencyPhone: cleanStr(rawProfile.emergencyPhone, 40),
    specialization: cleanStr(rawProfile.specialization, 120),
    licenseNumber: cleanStr(rawProfile.licenseNumber, 80),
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
  };

  const updated = updateSqlUserProfile(auth.user, {
    displayName,
    accountType,
    profile: profilePatch,
  });

  if (!updated) {
    return NextResponse.json(
      { error: "Profile not found in local directory. Save via cloud account profile instead." },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }

  redisSet(
    `session:profile:${updated.username}`,
    {
      displayName: updated.displayName,
      role: updated.role,
      accountType: updated.accountType,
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
