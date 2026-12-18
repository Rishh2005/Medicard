import { NextRequest, NextResponse } from "next/server";
import { issueToken } from "@/lib/server/auth";
import { getConfig } from "@/lib/server/config";
import { verifyIdentityCredential } from "@/lib/server/crypto";
import { cassandraWriteEvent, neo4jUpsertRelation } from "@/lib/server/polyglot";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_credential_payload" }, { status: 400 });
  }

  const credential =
    body && typeof body === "object" && !Array.isArray(body)
      ? (body as Record<string, unknown>).credential
      : null;

  const config = getConfig();
  try {
    const claims = verifyIdentityCredential(
      credential,
      config.IDENTITY_PUBLIC_KEY,
      config.IDENTITY_TRUSTED_ISSUER
    );
    const scopes = ["records:read", "records:write", "clinical:route", "identity:verify"];
    const accessToken = issueToken(claims.subject, scopes, config);

    cassandraWriteEvent({
      partitionKey: "auth-events",
      eventType: "CREDENTIAL_SIGN_IN",
      actor: claims.subject,
      payload: { issuer: claims.issuer },
    });

    neo4jUpsertRelation({
      fromId: `clinician:${claims.subject}`,
      fromLabel: claims.subject,
      fromType: "Clinician",
      relType: "VERIFIED_BY",
      toId: `issuer:${claims.issuer}`,
      toLabel: claims.issuer,
      toType: "Facility",
    });

    return NextResponse.json(
      {
        access_token: accessToken,
        token_type: "Bearer",
        expires_in: config.ACCESS_TOKEN_TTL_SECONDS,
        user: {
          username: claims.subject,
          displayName: claims.subject,
          role: "verified-credential",
          scopes,
        },
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "credential_verification_failed" },
      { status: 401 }
    );
  }
}
