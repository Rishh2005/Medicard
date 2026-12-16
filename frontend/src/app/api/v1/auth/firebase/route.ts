import { NextRequest, NextResponse } from "next/server";
import firebaseConfig from "../../../../../../../firebase-applet-config.json";
import { issueToken } from "@/lib/server/auth";
import { getConfig } from "@/lib/server/config";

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
      }
    );

    if (!verifyRes.ok) {
      return NextResponse.json({ error: "invalid_firebase_token" }, { status: 401 });
    }

    const payload = (await verifyRes.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        emailVerified?: boolean;
      }>;
    };

    const user = payload.users?.[0];
    if (!user?.localId || !user.emailVerified) {
      return NextResponse.json({ error: "unverified_firebase_user" }, { status: 401 });
    }

    const config = getConfig();
    const subject = user.email || user.localId;
    const scopes = ["records:read", "records:write", "clinical:route", "identity:verify"];
    const accessToken = issueToken(subject, scopes, config);

    return NextResponse.json(
      {
        access_token: accessToken,
        token_type: "Bearer",
        expires_in: config.ACCESS_TOKEN_TTL_SECONDS,
        scopes,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json({ error: "token_exchange_failed" }, { status: 502 });
  }
}
