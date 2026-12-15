import { NextRequest, NextResponse } from "next/server";
import { verifyBearerScope } from "@/lib/server/auth";
import { getConfig } from "@/lib/server/config";
import { patientPseudonym, verifyIdentityEnvelope } from "@/lib/server/crypto";
import { recordAuditEvent } from "@/lib/server/store";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const { auth, error } = verifyBearerScope(request, "identity:verify");
  if (error) return error;

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_identity_envelope" }, { status: 400 });
  }

  if (
    !payload ||
    typeof payload !== "object" ||
    Array.isArray(payload) ||
    !(payload as Record<string, unknown>).envelope ||
    typeof (payload as Record<string, unknown>).envelope !== "object" ||
    Array.isArray((payload as Record<string, unknown>).envelope)
  ) {
    return NextResponse.json({ error: "invalid_identity_envelope" }, { status: 400 });
  }

  const config = getConfig();
  try {
    const claims = verifyIdentityEnvelope(
      (payload as Record<string, unknown>).envelope,
      config.DATA_ENCRYPTION_KEY,
      config.IDENTITY_PUBLIC_KEY,
      config.IDENTITY_TRUSTED_ISSUER
    );
    const subjectRef = patientPseudonym(claims.subject, config.PATIENT_HMAC_KEY);
    recordAuditEvent("identity_credential_verified", auth.user, {
      subject_ref: subjectRef,
    });
    return NextResponse.json(
      {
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
