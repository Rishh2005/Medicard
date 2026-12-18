import { NextResponse } from "next/server";
import { getConfig } from "@/lib/server/config";
import { countSqlUsers } from "@/lib/server/polyglot";

export const dynamic = "force-dynamic";

export async function GET() {
  const config = getConfig();
  const totalAccounts = countSqlUsers() + Object.keys(config.AUTH_USERS).length;
  return NextResponse.json(
    {
      hasAccounts: totalAccounts > 0,
      trustedIssuer: config.IDENTITY_TRUSTED_ISSUER,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
