import { NextRequest, NextResponse } from "next/server";
import {
  type CareCategory,
  findNearbyCareFacilities,
  suggestCareLocations,
} from "@/lib/server/careNetworkLookup";

export const dynamic = "force-dynamic";
export const maxDuration = 20;

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;

  if (searchParams.get("suggest") === "1") {
    const q = searchParams.get("q") || "";
    const suggestions = await suggestCareLocations(q);
    return NextResponse.json(
      { suggestions },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  const query = searchParams.get("q") || "";
  const keyword = searchParams.get("keyword") || "";
  const rawType = (searchParams.get("type") || "hospital").toLowerCase();
  const category: CareCategory =
    rawType === "clinic" ||
    rawType === "pharmacy" ||
    rawType === "rehab" ||
    rawType === "all"
      ? rawType
      : "hospital";

  const latRaw = searchParams.get("lat");
  const lngRaw = searchParams.get("lng");
  const lat = latRaw !== null && latRaw !== "" ? Number(latRaw) : undefined;
  const lng = lngRaw !== null && lngRaw !== "" ? Number(lngRaw) : undefined;
  const radiusKm = Number(searchParams.get("radiusKm") || 10);
  const limit = Number(searchParams.get("limit") || 14);

  const result = await findNearbyCareFacilities({
    query,
    lat: typeof lat === "number" && Number.isFinite(lat) ? lat : undefined,
    lng: typeof lng === "number" && Number.isFinite(lng) ? lng : undefined,
    category,
    keyword,
    radiusKm,
    limit,
  });

  return NextResponse.json(result, {
    status: 200,
    headers: { "Cache-Control": "no-store" },
  });
}
