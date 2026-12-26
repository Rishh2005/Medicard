import { NextResponse } from "next/server";
import firebaseConfig from "../../../../../../firebase-applet-config.json";
import { getConfig } from "@/lib/server/config";
import { getDatabaseHealth } from "@/lib/server/db";
import { isGroqConfigured } from "@/lib/server/groq";
import { getStore } from "@/lib/server/store";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    getConfig();
    getStore();
    const dbHealth = await getDatabaseHealth();
    const googleMapsConfigured = Boolean(
      (process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "").trim()
    );
    return NextResponse.json(
      {
        status: "ok",
        mode: dbHealth.mode,
        connectedCount: dbHealth.connectedCount,
        mockedCount: dbHealth.mockedCount,
        checkedAt: dbHealth.checkedAt,
        services: {
          firebase: {
            configured: Boolean(firebaseConfig.projectId && firebaseConfig.firestoreDatabaseId),
            projectId: firebaseConfig.projectId,
            databaseIdConfigured: Boolean(firebaseConfig.firestoreDatabaseId),
            authDomain: firebaseConfig.authDomain,
          },
          maps: {
            provider: "openstreetmap",
            openstreetmapReady: true,
            googleMapsDirectionsLink: true,
            googleMapsKeyConfigured: googleMapsConfigured,
          },
          voiceAi: {
            groqConfigured: isGroqConfigured(),
          },
        },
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
