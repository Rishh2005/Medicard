import { NextRequest, NextResponse } from "next/server";
import { computeDrivingRoute } from "@/lib/server/careNetworkLookup";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const oLat = Number(searchParams.get("originLat"));
  const oLng = Number(searchParams.get("originLng"));
  const dLat = Number(searchParams.get("destLat"));
  const dLng = Number(searchParams.get("destLng"));

  if (
    !Number.isFinite(oLat) ||
    !Number.isFinite(oLng) ||
    !Number.isFinite(dLat) ||
    !Number.isFinite(dLng)
  ) {
    return NextResponse.json(
      { error: "Valid origin and destination coordinates are required." },
      { status: 400 }
    );
  }

  const route = await computeDrivingRoute(
    { lat: oLat, lng: oLng },
    { lat: dLat, lng: dLng }
  );
  return NextResponse.json(route, {
    status: 200,
    headers: { "Cache-Control": "no-store" },
  });
}
