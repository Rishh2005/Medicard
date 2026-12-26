import { NextRequest, NextResponse } from "next/server";
import firebaseConfig from "../../../../../../../firebase-applet-config.json";
import { issueToken } from "@/lib/server/auth";
import { getConfig } from "@/lib/server/config";
import { consumeHospitalVerificationCode } from "@/lib/server/hospitalCodes";
import {
  AccountType,
  cassandraWriteEvent,
  findSqlUser,
  toPublicSqlUser,
  upsertSqlUserFromAuth,
} from "@/lib/server/polyglot";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const parsedBody =
    body && typeof body === "object" && !Array.isArray(body)
      ? (body as {
          idToken?: unknown;
          accountType?: unknown;
          verificationCode?: unknown;
          registrationNumber?: unknown;
          facilityName?: unknown;
        })
      : {};

  const idToken =
    typeof parsedBody.idToken === "string" ? parsedBody.idToken.trim() : "";

  if (!idToken) {
    return NextResponse.json({ error: "missing_id_token" }, { status: 400 });
  }

  const requestedType: AccountType =
    parsedBody.accountType === "hospital"
      ? "hospital"
      : parsedBody.accountType === "doctor"
      ? "doctor"
      : "patient";

  try {
    const verifyApiKey =
      (process.env.FIREBASE_WEB_API_KEY || "").trim() || firebaseConfig.apiKey;
    const reqOrigin = request.headers.get("origin") || "";
    const safeReferer = reqOrigin.startsWith("https://") || reqOrigin.startsWith("http://localhost")
      ? reqOrigin
      : `https://${firebaseConfig.authDomain}`;

    const verifyRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(verifyApiKey)}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Referer: safeReferer,
        },
        body: JSON.stringify({ idToken }),
        cache: "no-store",
        signal: AbortSignal.timeout(7000),
      }
    );

    if (!verifyRes.ok) {
      return NextResponse.json(
        {
          error:
            verifyRes.status === 403
              ? "firebase_key_restricted"
              : "invalid_firebase_token",
        },
        { status: verifyRes.status === 403 ? 502 : 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    const payload = (await verifyRes.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        displayName?: string;
        emailVerified?: boolean;
        disabled?: boolean;
      }>;
    };

    const user = payload.users?.[0];
    if (!user?.localId || user.disabled) {
      return NextResponse.json(
        { error: "invalid_firebase_token" },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    const config = getConfig();
    const subject = (user.email || user.localId).trim().toLowerCase();

    // Authoritative stored accountType prevents privilege escalation.
    // Hospitals signing up via Google must verify an explicit code if not already registered as hospital.
    const existing = findSqlUser(subject);
    let resolvedType: AccountType = existing?.accountType || "patient";
    let hospitalVerified = existing?.profile.hospitalVerified;
    let verificationMethod = existing?.profile.verificationMethod;
    let licenseNumber = existing?.profile.licenseNumber;
    let facilityName = existing?.profile.facilityName;

    if (!existing) {
      if (requestedType === "hospital") {
        const code =
          typeof parsedBody.verificationCode === "string" ? parsedBody.verificationCode.trim() : "";
        const regNo =
          typeof parsedBody.registrationNumber === "string"
            ? parsedBody.registrationNumber.trim().slice(0, 80)
            : "";
        if (!code || regNo.length < 5) {
          return NextResponse.json(
            {
              error:
                "Hospital registration number and verification code are required to create a Hospital account.",
            },
            { status: 403, headers: { "Cache-Control": "no-store" } }
          );
        }
        const check = consumeHospitalVerificationCode({
          email: subject,
          registrationNumber: regNo,
          code,
        });
        if (!check.valid) {
          return NextResponse.json(
            { error: check.error || "Invalid hospital verification code." },
            { status: 403, headers: { "Cache-Control": "no-store" } }
          );
        }
        resolvedType = "hospital";
        hospitalVerified = true;
        verificationMethod = check.method;
        licenseNumber = regNo;
        if (typeof parsedBody.facilityName === "string" && parsedBody.facilityName.trim()) {
          facilityName = parsedBody.facilityName.trim().slice(0, 160);
        }
      } else {
        resolvedType = requestedType;
      }
    }

    // Least-privilege scopes: patients only get records:read
    const scopes =
      resolvedType === "patient"
        ? ["records:read"]
        : user.emailVerified
        ? ["records:read", "records:write", "clinical:route", "identity:verify"]
        : ["records:read", "records:write", "clinical:route"];

    const sqlUser = upsertSqlUserFromAuth({
      username: subject,
      displayName: user.displayName || facilityName || user.email || subject,
      accountType: resolvedType,
      scopes,
      profilePatch: {
        ...(hospitalVerified !== undefined ? { hospitalVerified } : {}),
        ...(verificationMethod ? { verificationMethod } : {}),
        ...(licenseNumber ? { licenseNumber } : {}),
        ...(facilityName ? { facilityName } : {}),
      },
    });

    const accessToken = issueToken(subject, scopes, config);

    cassandraWriteEvent({
      partitionKey: "auth-events",
      eventType: "FIREBASE_TOKEN_EXCHANGE",
      actor: subject,
      payload: { emailVerified: Boolean(user.emailVerified), accountType: resolvedType },
    });

    return NextResponse.json(
      {
        access_token: accessToken,
        token_type: "Bearer",
        expires_in: config.ACCESS_TOKEN_TTL_SECONDS,
        scopes,
        accountType: resolvedType,
        emailVerified: Boolean(user.emailVerified),
        user: toPublicSqlUser(sqlUser),
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json({ error: "token_exchange_failed" }, { status: 502 });
  }
}
