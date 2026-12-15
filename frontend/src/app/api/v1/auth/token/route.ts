import { NextRequest, NextResponse } from "next/server";
import { authenticateUser, issueToken } from "@/lib/server/auth";
import { getConfig } from "@/lib/server/config";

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
  const config = getConfig();
  const scopes = authenticateUser(username, password, config.AUTH_USERS);
  if (!scopes) {
    return NextResponse.json({ error: "invalid_credentials" }, { status: 401 });
  }

  return NextResponse.json(
    {
      access_token: issueToken(username, scopes, config),
      token_type: "Bearer",
      expires_in: config.ACCESS_TOKEN_TTL_SECONDS,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
