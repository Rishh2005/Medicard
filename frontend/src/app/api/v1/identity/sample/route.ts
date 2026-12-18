import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { verifyBearerScope } from "@/lib/server/auth";
import { getConfig } from "@/lib/server/config";
import { canonicalJsonBytes } from "@/lib/server/crypto";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const { auth, error } = verifyBearerScope(request, "identity:verify");
  if (error) return error;

  const config = getConfig();
  if (!config.IDENTITY_PRIVATE_KEY) {
    return NextResponse.json(
      { error: "external_issuer_configured", detail: "Credential signing uses the configured external issuer key." },
      { status: 400 }
    );
  }

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const rawSubject =
    body && typeof body === "object" && !Array.isArray(body) && typeof (body as { subject?: unknown }).subject === "string"
      ? (body as { subject: string }).subject.trim().slice(0, 128)
      : "";

  const subject = rawSubject || auth.user || "clinician-verified";
  const expiresAt = Math.floor(Date.now() / 1000) + 3600;
  const payload = {
    issuer: config.IDENTITY_TRUSTED_ISSUER,
    subject,
    expires_at: expiresAt,
  };

  const privateKeyObj = crypto.createPrivateKey(config.IDENTITY_PRIVATE_KEY);
  const signature = crypto.sign(null, canonicalJsonBytes(payload), privateKeyObj).toString("base64url");

  return NextResponse.json(
    {
      credential: {
        ...payload,
        signature,
      },
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
