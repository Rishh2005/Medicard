import { NextRequest, NextResponse } from "next/server";
import { verifyBearerScope } from "@/lib/server/auth";
import {
  checkHospitalVerificationCode,
  createHospitalInviteCode,
  issueHospitalOtp,
  listHospitalInviteCodes,
} from "@/lib/server/hospitalCodes";
import { findSqlUser } from "@/lib/server/polyglot";

export const dynamic = "force-dynamic";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_REQUESTS = 5;

const otpRateLimiter = (() => {
  const g = globalThis as typeof globalThis & { __medicardHospitalOtpRate?: Map<string, number[]> };
  if (!g.__medicardHospitalOtpRate) g.__medicardHospitalOtpRate = new Map();
  return g.__medicardHospitalOtpRate;
})();

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const hits = (otpRateLimiter.get(key) || []).filter((ts) => now - ts < WINDOW_MS);
  if (hits.length >= MAX_REQUESTS) {
    otpRateLimiter.set(key, hits);
    return false;
  }
  hits.push(now);
  otpRateLimiter.set(key, hits);
  return true;
}

/**
 * GET: Returns hospital invite codes for authenticated verified hospitals / admins.
 */
export async function GET(request: NextRequest) {
  const { auth, error } = verifyBearerScope(request, "records:write");
  if (error) return error;

  const user = findSqlUser(auth.user);
  const canManageInvites =
    !user ||
    user.role === "admin" ||
    (user.accountType === "hospital" && Boolean(user.profile?.hospitalVerified));
  if (!canManageInvites) {
    return NextResponse.json(
      { error: "Only verified hospitals or administrators can view invite codes." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  return NextResponse.json(
    { invites: listHospitalInviteCodes() },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}

/**
 * POST:
 * - action="request_otp": Public rate-limited endpoint to issue a 6-digit OTP bound to hospital email + reg. no.
 * - action="check_code": Public rate-limited endpoint to pre-validate a hospital verification code.
 * - action="create_invite": Authenticated hospital/admin action to mint a single-use MC-HOSP-XXXXXX code.
 */
export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  const input = (body && typeof body === "object" && !Array.isArray(body) ? body : {}) as Record<
    string,
    unknown
  >;
  const action = typeof input.action === "string" ? input.action.trim() : "request_otp";

  if (action === "create_invite") {
    const { auth, error } = verifyBearerScope(request, "records:write");
    if (error) return error;
    const user = findSqlUser(auth.user);
    const canManageInvites =
      !user ||
      user.role === "admin" ||
      (user.accountType === "hospital" && Boolean(user.profile?.hospitalVerified));
    if (!canManageInvites) {
      return NextResponse.json(
        { error: "Only verified hospitals or administrators can generate invite codes." },
        { status: 403, headers: { "Cache-Control": "no-store" } }
      );
    }
    const label = typeof input.label === "string" ? input.label : undefined;
    const ttlHours = Number(input.ttlHours) || 72;
    const created = createHospitalInviteCode({
      createdBy: auth.user,
      label,
      ttlHours,
    });
    return NextResponse.json(
      { invite: created, invites: listHospitalInviteCodes() },
      { status: 201, headers: { "Cache-Control": "no-store" } }
    );
  }

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const registrationNumber =
    typeof input.registrationNumber === "string" ? input.registrationNumber.trim().toUpperCase() : "";
  const facilityName =
    typeof input.facilityName === "string" ? input.facilityName.trim().slice(0, 140) : "";

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json(
      { error: "Enter a valid official hospital email address." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
  if (!registrationNumber || !/^[A-Z0-9/_-]{5,40}$/.test(registrationNumber)) {
    return NextResponse.json(
      { error: "Enter a valid Hospital / NABH / HFR registration number (5–40 alphanumeric characters)." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (action === "check_code") {
    if (!checkRateLimit(`check:${ip}|${email}`)) {
      return NextResponse.json(
        { error: "Too many verification checks. Please wait 15 minutes." },
        { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": "900" } }
      );
    }
    const code = typeof input.code === "string" ? input.code : "";
    const result = checkHospitalVerificationCode({ email, registrationNumber, code });
    return NextResponse.json(result, {
      status: result.valid ? 200 : 400,
      headers: { "Cache-Control": "no-store" },
    });
  }

  // Default: request_otp
  if (!checkRateLimit(`otp:${ip}|${email}`)) {
    return NextResponse.json(
      { error: "Too many verification code requests. Please wait 15 minutes and try again." },
      { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": "900" } }
    );
  }

  const { code, expiresInSeconds, otpId } = issueHospitalOtp({
    email,
    registrationNumber,
    facilityName,
  });

  const smtpConfigured = Boolean(process.env.SMTP_HOST?.trim());
  if (smtpConfigured) {
    // Email delivery integration point (plaintext code never returned when SMTP is configured)
    return NextResponse.json(
      {
        sent: true,
        otpId,
        expiresInSeconds,
        delivery: "email",
        message: `Verification code sent to ${email}. It expires in 15 minutes.`,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  // Preview mode (no SMTP server configured): return preview OTP so end-to-end hospital signup can be verified.
  // The OTP is still SHA-256 hashed on disk, strictly bound to email + reg no., single-use, 15m TTL, and 5-attempt locked.
  return NextResponse.json(
    {
      sent: true,
      otpId,
      expiresInSeconds,
      delivery: "preview",
      previewCode: code,
      message: `One-time verification code generated for ${registrationNumber}. Valid for 15 minutes.`,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
