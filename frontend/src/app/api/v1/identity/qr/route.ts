import { NextRequest, NextResponse } from "next/server";
import { verifyBearerScope } from "@/lib/server/auth";
import { getConfig } from "@/lib/server/config";
import {
  encryptJson,
  patientPseudonym,
  verifyIdentityCredential,
} from "@/lib/server/crypto";
import { recordAuditEvent } from "@/lib/server/store";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const { auth, error } = verifyBearerScope(request, "identity:verify");
  if (error) return error;

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_identity_credential" }, { status: 400 });
  }

  if (
    !payload ||
    typeof payload !== "object" ||
    Array.isArray(payload) ||
    !(payload as Record<string, unknown>).credential ||
    typeof (payload as Record<string, unknown>).credential !== "object" ||
    Array.isArray((payload as Record<string, unknown>).credential)
  ) {
    return NextResponse.json({ error: "invalid_identity_credential" }, { status: 400 });
  }

  const config = getConfig();
  try {
    const credential = (payload as Record<string, unknown>).credential;
    const claims = verifyIdentityCredential(
      credential,
      config.IDENTITY_PUBLIC_KEY,
      config.IDENTITY_TRUSTED_ISSUER
    );
    const envelope = encryptJson(credential, config.DATA_ENCRYPTION_KEY);
    const subjectRef = patientPseudonym(claims.subject, config.PATIENT_HMAC_KEY);
    recordAuditEvent("identity_qr_created", auth.user, {
      subject_ref: subjectRef,
    });
    return NextResponse.json(
      {
        envelope,
        verified: true,
        issuer: claims.issuer,
        subject_ref: subjectRef,
        expires_at: claims.expires_at,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json({ error: "identity_verification_failed" }, { status: 400 });
  }
}
