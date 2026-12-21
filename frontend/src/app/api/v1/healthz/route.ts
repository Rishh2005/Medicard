import { NextResponse } from "next/server";
import { getConfig } from "@/lib/server/config";
import { getDatabaseHealth } from "@/lib/server/db";
import { getStore } from "@/lib/server/store";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    getConfig();
    getStore();
    const dbHealth = await getDatabaseHealth();
    return NextResponse.json(
      {
        status: "ok",
        mode: dbHealth.mode,
        connectedCount: dbHealth.connectedCount,
        mockedCount: dbHealth.mockedCount,
        checkedAt: dbHealth.checkedAt,
        backends: Object.fromEntries(
          Object.values(dbHealth.backends).map((b) => [
            b.name,
            {
              configured: b.configured,
              mode: b.mode,
              healthy: b.healthy,
              reason: b.reason,
              latencyMs: b.latencyMs,
            },
          ])
        ),
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { status: "unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
