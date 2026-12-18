import { NextRequest, NextResponse } from "next/server";
import { authenticateUser, issueToken } from "@/lib/server/auth";
import { getConfig } from "@/lib/server/config";
import { cassandraWriteEvent, redisSet } from "@/lib/server/polyglot";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_credentials" }, { status: 401 });
  }

  if (
    !payload ||
    typeof payload !== "object" ||
    Array.isArray(payload) ||
    typeof (payload as Record<string, unknown>).username !== "string" ||
    typeof (payload as Record<string, unknown>).password !== "string"
  ) {
    return NextResponse.json({ error: "invalid_credentials" }, { status: 401 });
  }

  const { username, password } = payload as { username: string; password: string };
  const cleanUser = username.trim();
  const config = getConfig();
  const authResult = authenticateUser(cleanUser, password, config.AUTH_USERS);
  if (!authResult) {
    return NextResponse.json({ error: "invalid_credentials" }, { status: 401 });
  }

  redisSet(`session:profile:${cleanUser}`, {
    displayName: authResult.displayName || cleanUser,
    role: authResult.role || "clinician",
  }, 600);

  cassandraWriteEvent({
    partitionKey: "auth-events",
    eventType: "PASSWORD_SIGN_IN",
    actor: cleanUser,
    payload: { role: authResult.role || "clinician" },
  });

  return NextResponse.json(
    {
      access_token: issueToken(cleanUser, authResult.scopes, config),
      token_type: "Bearer",
      expires_in: config.ACCESS_TOKEN_TTL_SECONDS,
      user: {
        username: cleanUser,
        displayName: authResult.displayName || cleanUser,
        role: authResult.role || "clinician",
        scopes: authResult.scopes,
      },
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
