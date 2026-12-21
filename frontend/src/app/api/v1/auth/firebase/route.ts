import { NextRequest, NextResponse } from "next/server";
import firebaseConfig from "../../../../../../../firebase-applet-config.json";
import { issueToken } from "@/lib/server/auth";
import { getConfig } from "@/lib/server/config";
import { cassandraWriteEvent } from "@/lib/server/polyglot";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const idToken =
    body && typeof body === "object" && !Array.isArray(body) && typeof (body as { idToken?: unknown }).idToken === "string"
      ? (body as { idToken: string }).idToken.trim()
      : "";

  if (!idToken) {
    return NextResponse.json({ error: "missing_id_token" }, { status: 400 });
  }

  try {
    const verifyRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      }
    );

    if (!verifyRes.ok) {
      return NextResponse.json(
        { error: "invalid_firebase_token" },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    const payload = (await verifyRes.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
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
    const subject = user.email || user.localId;
    const scopes = user.emailVerified
      ? ["records:read", "records:write", "clinical:route", "identity:verify"]
      : ["records:read", "records:write", "clinical:route"];
    const accessToken = issueToken(subject, scopes, config);

    cassandraWriteEvent({
      partitionKey: "auth-events",
      eventType: "FIREBASE_TOKEN_EXCHANGE",
      actor: subject,
      payload: { emailVerified: Boolean(user.emailVerified) },
    });

    return NextResponse.json(
      {
        access_token: accessToken,
        token_type: "Bearer",
        expires_in: config.ACCESS_TOKEN_TTL_SECONDS,
        scopes,
        emailVerified: Boolean(user.emailVerified),
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json({ error: "token_exchange_failed" }, { status: 502 });
  }
}
