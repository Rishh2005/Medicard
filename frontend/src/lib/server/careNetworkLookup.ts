export type CareCategory = "hospital" | "clinic" | "pharmacy" | "rehab" | "all";

export interface RealCareFacility {
  id: string;
  name: string;
  category: string;
  address: string;
  location: { lat: number; lng: number };
  distanceKm: number;
  phone?: string;
  emergency?: boolean;
  openingHours?: string;
  website?: string;
  source: "openstreetmap";
}

export interface LocationSuggestion {
  id: string;
  label: string;
  name: string;
  location: { lat: number; lng: number };
}

export interface NearbyFacilitiesResult {
  ok: boolean;
  query: string;
  resolvedAreaLabel: string;
  center: { lat: number; lng: number } | null;
  radiusKm: number;
  facilities: RealCareFacility[];
  notice?: string;
}

const APP_REF_URL = (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || "https://medixcard.netlify.app").trim();

const OSM_HEADERS = {
  "User-Agent": `MediCardHealthApp/1.0 (${APP_REF_URL})`,
  Accept: "application/json",
  "Accept-Language": "en",
};

const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://lz4.overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];

const MEDICAL_TYPES = new Set([
  "hospital",
  "clinic",
  "doctors",
  "pharmacy",
  "dentist",
  "rehabilitation",
  "physiotherapist",
  "centre",
  "hospice",
  "nursing_home",
  "laboratory",
  "optometrist",
]);

const MEDICAL_NAME_RE =
  /\b(hospital|clinic|medical|health|care|pharma|pharmacy|chemist|nursing|dispensary|diagnostic|medicare|medicity|apollo|fortis|aiims|manipal|max|medanta|lilavati|kokilaben|hinduja|aster|narayana|kims|care hospital|eye|dental|maternity|trauma|ortho|heart|institute of medical)\b/i;

const EXCLUDED_CLASSES = new Set([
  "highway",
  "railway",
  "waterway",
  "natural",
  "landuse",
  "boundary",
  "place",
]);

const nearbyCache = new Map<string, { expiresAt: number; data: NearbyFacilitiesResult }>();

export function haversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLon = Math.sin(dLon / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLon * sinLon;
  return Number((2 * R * Math.asin(Math.min(1, Math.sqrt(h)))).toFixed(2));
}

async function fetchJsonWithTimeout<T>(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

interface NominatimItem {
  place_id?: number;
  osm_type?: string;
  osm_id?: number;
  lat: string;
  lon: string;
  class?: string;
  type?: string;
  name?: string;
  display_name?: string;
  address?: Record<string, string | undefined>;
  extratags?: Record<string, string | undefined> | null;
}

interface OverpassElement {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string | undefined>;
}

function formatNominatimAddress(item: NominatimItem): string {
  const addr = item.address || {};
  const parts = [
    addr.house_number && addr.road
      ? `${addr.house_number} ${addr.road}`
      : addr.road,
    addr.neighbourhood || addr.suburb || addr.quarter,
    addr.city || addr.town || addr.village || addr.state_district,
    addr.state,
    addr.postcode,
  ].filter(Boolean);
  if (parts.length > 0) return parts.join(", ");
  const dn = (item.display_name || "").split(",").map((s) => s.trim());
  return dn.slice(1, 5).join(", ") || item.display_name || "Address listed on map";
}

function formatOverpassAddress(tags: Record<string, string | undefined>): string {
  const parts = [
    tags["addr:full"],
    [tags["addr:housenumber"], tags["addr:street"]].filter(Boolean).join(" "),
    tags["addr:suburb"] || tags["addr:neighbourhood"],
    tags["addr:city"] || tags["addr:district"],
    tags["addr:state"],
    tags["addr:postcode"],
  ].filter(Boolean);
  return parts.join(", ") || "Location verified on OpenStreetMap";
}

function pickPhone(tags?: Record<string, string | undefined> | null): string | undefined {
  if (!tags) return undefined;
  const raw =
    tags.phone ||
    tags["contact:phone"] ||
    tags["contact:mobile"] ||
    tags.mobile ||
    tags["telephone"];
  if (!raw) return undefined;
  const first = raw.split(";")[0]?.trim();
  return first && first.length >= 6 ? first : undefined;
}

function mapCategoryLabel(type?: string, name?: string): string {
  const t = (type || "").toLowerCase();
  if (t === "hospital") return "Hospital";
  if (t === "pharmacy") return "Pharmacy";
  if (t === "rehabilitation" || t === "physiotherapist") return "Physical Rehab";
  if (t === "clinic" || t === "doctors") return "Medical Clinic";
  if (name && /pharmacy|chemist|medical store/i.test(name)) return "Pharmacy";
  if (name && /rehab|physio/i.test(name)) return "Physical Rehab";
  if (name && /clinic/i.test(name)) return "Medical Clinic";
  return "Healthcare Facility";
}

function matchesCategoryFilter(
  category: CareCategory,
  type: string | undefined,
  name: string
): boolean {
  if (category === "all") return true;
  const t = (type || "").toLowerCase();
  const n = name.toLowerCase();
  if (category === "hospital") {
    return t === "hospital" || /\bhospital\b|\bmedicity\b|\baiims\b|\binfirmary\b/i.test(n);
  }
  if (category === "pharmacy") {
    return t === "pharmacy" || /\bpharmacy\b|\bchemist\b|\bmedical store\b|\bdrug\b/i.test(n);
  }
  if (category === "rehab") {
    return (
      t === "rehabilitation" ||
      t === "physiotherapist" ||
      /\brehab|\bphysio/i.test(n)
    );
  }
  return (
    t === "clinic" ||
    t === "doctors" ||
    t === "hospital" ||
    /\bclinic\b|\bhealth cent|\bpolyclinic\b|\bmedical\b|\bhospital\b/i.test(n)
  );
}

function isRealMedicalNominatim(item: NominatimItem): boolean {
  const cls = (item.class || "").toLowerCase();
  const typ = (item.type || "").toLowerCase();
  const name = (item.name || item.display_name?.split(",")[0] || "").trim();
  if (!name || name.length < 2) return false;
  if (EXCLUDED_CLASSES.has(cls)) return false;
  if (cls === "amenity" || cls === "healthcare") {
    return MEDICAL_TYPES.has(typ) || MEDICAL_NAME_RE.test(name);
  }
  return MEDICAL_TYPES.has(typ) || MEDICAL_NAME_RE.test(name);
}

export async function suggestCareLocations(query: string): Promise<LocationSuggestion[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
    q
  )}&format=json&addressdetails=1&limit=6`;
  const rows = await fetchJsonWithTimeout<NominatimItem[]>(
    url,
    { headers: OSM_HEADERS },
    4500
  );
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((r) => Number.isFinite(Number(r.lat)) && Number.isFinite(Number(r.lon)))
    .map((r, idx) => ({
      id: String(r.place_id || `${r.lat}-${r.lon}-${idx}`),
      label: r.display_name || r.name || q,
      name: r.name || (r.display_name || "").split(",")[0] || q,
      location: { lat: Number(r.lat), lng: Number(r.lon) },
    }));
}

function categoryToSearchTerms(category: CareCategory, keyword?: string): string[] {
  const cleanKw = (keyword || "").trim();
  if (cleanKw) return [cleanKw];
  if (category === "hospital") return ["hospital"];
  if (category === "pharmacy") return ["pharmacy"];
  if (category === "rehab") return ["physiotherapy", "rehabilitation clinic"];
  if (category === "clinic") return ["medical clinic", "clinic"];
  return ["hospital", "clinic"];
}

export async function findNearbyCareFacilities(input: {
  query?: string;
  lat?: number;
  lng?: number;
  category?: CareCategory;
  keyword?: string;
  radiusKm?: number;
  limit?: number;
}): Promise<NearbyFacilitiesResult> {
  const query = (input.query || "").trim();
  const keyword = (input.keyword || "").trim();
  const category: CareCategory = input.category || "hospital";
  const radiusKm = Math.max(1, Math.min(50, Number(input.radiusKm) || 10));
  const limit = Math.max(1, Math.min(20, Number(input.limit) || 10));

  const cacheKey = `${query.toLowerCase()}|${input.lat?.toFixed(3) ?? ""}|${
    input.lng?.toFixed(3) ?? ""
  }|${category}|${keyword.toLowerCase()}|${radiusKm}`;
  const cached = nearbyCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return {
      ...cached.data,
      facilities: cached.data.facilities.slice(0, limit),
    };
  }

  let center: { lat: number; lng: number } | null =
    typeof input.lat === "number" &&
    typeof input.lng === "number" &&
    Number.isFinite(input.lat) &&
    Number.isFinite(input.lng)
      ? { lat: input.lat, lng: input.lng }
      : null;

  let resolvedAreaLabel = query || "Selected map area";
  const seedFacilities: RealCareFacility[] = [];

  if (query) {
    const geoUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
      query
    )}&format=json&addressdetails=1&extratags=1&limit=5`;
    const geoRows = await fetchJsonWithTimeout<NominatimItem[]>(
      geoUrl,
      { headers: OSM_HEADERS },
      5500
    );

    if (Array.isArray(geoRows) && geoRows.length > 0) {
      const top = geoRows[0];
      const topLat = Number(top.lat);
      const topLng = Number(top.lon);
      if (Number.isFinite(topLat) && Number.isFinite(topLng)) {
        center = { lat: topLat, lng: topLng };
        resolvedAreaLabel =
          (top.display_name || "")
            .split(",")
            .slice(0, 3)
            .map((s) => s.trim())
            .filter(Boolean)
            .join(", ") || query;
      }

      if (center) {
        for (const item of geoRows) {
          if (!isRealMedicalNominatim(item)) continue;
          const lat = Number(item.lat);
          const lng = Number(item.lon);
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
          const name = (item.name || item.display_name?.split(",")[0] || "").trim();
          seedFacilities.push({
            id: `nom-${item.place_id || `${lat}-${lng}`}`,
            name,
            category: mapCategoryLabel(item.type, name),
            address: formatNominatimAddress(item),
            location: { lat, lng },
            distanceKm: haversineKm(center, { lat, lng }),
            phone: pickPhone(item.extratags),
            emergency: item.extratags?.emergency === "yes" ? true : undefined,
            openingHours: item.extratags?.opening_hours || undefined,
            website: item.extratags?.website || item.extratags?.["contact:website"] || undefined,
            source: "openstreetmap",
          });
        }
      }
    }
  } else if (center) {
    const revUrl = `https://nominatim.openstreetmap.org/reverse?lat=${center.lat}&lon=${center.lng}&format=json&zoom=14`;
    const rev = await fetchJsonWithTimeout<{ display_name?: string }>(
      revUrl,
      { headers: OSM_HEADERS },
      3000
    );
    if (rev?.display_name) {
      resolvedAreaLabel = rev.display_name
        .split(",")
        .slice(0, 3)
        .map((s) => s.trim())
        .join(", ");
    } else {
      resolvedAreaLabel = `${center.lat.toFixed(4)}, ${center.lng.toFixed(4)}`;
    }
  }

  if (!center) {
    return {
      ok: false,
      query,
      resolvedAreaLabel: query || "Unknown location",
      center: null,
      radiusKm,
      facilities: [],
      notice: query
        ? `Could not locate "${query}" on the map. Try adding your city or pincode (e.g. "Bandra, Mumbai").`
        : "Enter a city, neighborhood, pincode, or tap Use My GPS to locate nearby hospitals.",
    };
  }

  const latDelta = radiusKm / 111.32;
  const lngDelta = radiusKm / (111.32 * Math.max(0.2, Math.cos((center.lat * Math.PI) / 180)));
  const minLat = center.lat - latDelta;
  const maxLat = center.lat + latDelta;
  const minLng = center.lng - lngDelta;
  const maxLng = center.lng + lngDelta;
  const viewbox = `${minLng.toFixed(5)},${maxLat.toFixed(5)},${maxLng.toFixed(5)},${minLat.toFixed(5)}`;

  const searchTerms = categoryToSearchTerms(category, keyword);
  const nominatimPromises = searchTerms.map((term) => {
    const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
      term
    )}&viewbox=${encodeURIComponent(
      viewbox
    )}&bounded=1&format=json&addressdetails=1&extratags=1&limit=18`;
    return fetchJsonWithTimeout<NominatimItem[]>(url, { headers: OSM_HEADERS }, 5000);
  });

  const combinedQueryPromise =
    query && !MEDICAL_NAME_RE.test(query)
      ? fetchJsonWithTimeout<NominatimItem[]>(
          `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
            `${searchTerms[0]} ${query}`
          )}&format=json&addressdetails=1&extratags=1&limit=15`,
          { headers: OSM_HEADERS },
          5000
        )
      : Promise.resolve(null);

  const amenityFilter =
    category === "pharmacy"
      ? "pharmacy"
      : category === "rehab"
      ? "clinic|doctors|rehabilitation"
      : category === "clinic"
      ? "clinic|doctors|hospital"
      : "hospital|clinic";

  const radiusMeters = Math.round(Math.min(radiusKm, 25) * 1000);
  const overpassQuery = `[out:json][timeout:4];(node["amenity"~"${amenityFilter}"](around:${radiusMeters},${center.lat.toFixed(
    5
  )},${center.lng.toFixed(5)});way["amenity"~"${amenityFilter}"](around:${radiusMeters},${center.lat.toFixed(
    5
  )},${center.lng.toFixed(5)}););out center 25;`;

  const overpassPromise = (async (): Promise<{ elements?: OverpassElement[] } | null> => {
    const body = `data=${encodeURIComponent(overpassQuery)}`;
    for (const endpoint of OVERPASS_ENDPOINTS) {
      const data = await fetchJsonWithTimeout<{ elements?: OverpassElement[] }>(
        endpoint,
        {
          method: "POST",
          headers: {
            ...OSM_HEADERS,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body,
        },
        3600
      );
      if (data && Array.isArray(data.elements)) {
        return data;
      }
    }
    return null;
  })();

  const [boundedGroups, combinedRows, overpassData] = await Promise.all([
    Promise.all(nominatimPromises),
    combinedQueryPromise,
    overpassPromise,
  ]);

  const candidates: RealCareFacility[] = [...seedFacilities];

  const ingestNominatim = (rows: NominatimItem[] | null) => {
    if (!Array.isArray(rows)) return;
    for (const item of rows) {
      if (!isRealMedicalNominatim(item)) continue;
      const lat = Number(item.lat);
      const lng = Number(item.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || !center) continue;
      const name = (item.name || item.display_name?.split(",")[0] || "").trim();
      const dist = haversineKm(center, { lat, lng });
      if (dist > radiusKm * 1.6 && !keyword) continue;
      candidates.push({
        id: `nom-${item.place_id || `${lat}-${lng}`}`,
        name,
        category: mapCategoryLabel(item.type, name),
        address: formatNominatimAddress(item),
        location: { lat, lng },
        distanceKm: dist,
        phone: pickPhone(item.extratags),
        emergency: item.extratags?.emergency === "yes" ? true : undefined,
        openingHours: item.extratags?.opening_hours || undefined,
        website: item.extratags?.website || item.extratags?.["contact:website"] || undefined,
        source: "openstreetmap",
      });
    }
  };

  boundedGroups.forEach(ingestNominatim);
  ingestNominatim(combinedRows);

  if (Array.isArray(overpassData?.elements)) {
    for (const el of overpassData.elements) {
      const tags = el.tags || {};
      const name = (tags.name || tags["name:en"] || "").trim();
      const lat = el.lat ?? el.center?.lat;
      const lng = el.lon ?? el.center?.lon;
      if (!name || typeof lat !== "number" || typeof lng !== "number") continue;
      const dist = haversineKm(center, { lat, lng });
      candidates.push({
        id: `ov-${el.type}-${el.id}`,
        name,
        category: mapCategoryLabel(tags.amenity || tags.healthcare, name),
        address: formatOverpassAddress(tags),
        location: { lat, lng },
        distanceKm: dist,
        phone: pickPhone(tags),
        emergency: tags.emergency === "yes" ? true : undefined,
        openingHours: tags.opening_hours || undefined,
        website: tags.website || tags["contact:website"] || undefined,
        source: "openstreetmap",
      });
    }
  }

  const deduped: RealCareFacility[] = [];
  for (const item of candidates) {
    if (!keyword && !matchesCategoryFilter(category, item.category, item.name)) {
      if (category !== "clinic") continue;
    }
    const normName = item.name.toLowerCase().replace(/[^a-z0-9]+/g, "");
    const existingIdx = deduped.findIndex((d) => {
      const dNorm = d.name.toLowerCase().replace(/[^a-z0-9]+/g, "");
      return dNorm === normName && haversineKm(d.location, item.location) < 0.35;
    });
    if (existingIdx === -1) {
      deduped.push(item);
    } else {
      const existing = deduped[existingIdx];
      deduped[existingIdx] = {
        ...existing,
        phone: existing.phone || item.phone,
        emergency: existing.emergency || item.emergency,
        openingHours: existing.openingHours || item.openingHours,
        website: existing.website || item.website,
        address:
          existing.address.length >= item.address.length ? existing.address : item.address,
      };
    }
  }

  deduped.sort((a, b) => a.distanceKm - b.distanceKm);

  const result: NearbyFacilitiesResult = {
    ok: true,
    query,
    resolvedAreaLabel,
    center,
    radiusKm,
    facilities: deduped.slice(0, 20),
    notice:
      deduped.length === 0
        ? `No OpenStreetMap ${category === "all" ? "medical" : category} records found within ${radiusKm} km of ${resolvedAreaLabel}. Try increasing the radius or searching a broader city name.`
        : undefined,
  };

  nearbyCache.set(cacheKey, { expiresAt: Date.now() + 5 * 60_000, data: result });
  if (nearbyCache.size > 120) {
    const oldestKey = nearbyCache.keys().next().value;
    if (oldestKey) nearbyCache.delete(oldestKey);
  }

  return {
    ...result,
    facilities: result.facilities.slice(0, limit),
  };
}

export async function computeDrivingRoute(
  origin: { lat: number; lng: number },
  destination: { lat: number; lng: number }
): Promise<{
  distanceKm: number;
  durationMins: number;
  coordinates: Array<[number, number]>;
  estimated: boolean;
}> {
  const url = `https://router.project-osrm.org/route/v1/driving/${origin.lng.toFixed(
    5
  )},${origin.lat.toFixed(5)};${destination.lng.toFixed(5)},${destination.lat.toFixed(
    5
  )}?overview=simplified&geometries=geojson`;

  const res = await fetchJsonWithTimeout<{
    code?: string;
    routes?: Array<{
      distance?: number;
      duration?: number;
      geometry?: { coordinates?: Array<[number, number]> };
    }>;
  }>(url, { headers: OSM_HEADERS }, 4500);

  const route = res?.code === "Ok" ? res.routes?.[0] : undefined;
  if (route && typeof route.distance === "number" && typeof route.duration === "number") {
    return {
      distanceKm: Number((route.distance / 1000).toFixed(1)),
      durationMins: Math.max(1, Math.round(route.duration / 60)),
      coordinates: Array.isArray(route.geometry?.coordinates)
        ? route.geometry.coordinates
        : [
            [origin.lng, origin.lat],
            [destination.lng, destination.lat],
          ],
      estimated: false,
    };
  }

  const directKm = haversineKm(origin, destination);
  return {
    distanceKm: Number(directKm.toFixed(1)),
    durationMins: Math.max(2, Math.round((directKm / 26) * 60)),
    coordinates: [
      [origin.lng, origin.lat],
      [destination.lng, destination.lat],
    ],
    estimated: true,
  };
}

export function parseHospitalSearchIntent(message: string): {
  isHospitalQuery: boolean;
  category: CareCategory;
  locationQuery: string;
  radiusKm: number;
  specificFacilityQuery: string;
} {
  const raw = message.trim();
  const lower = raw.toLowerCase();

  const facilityWord =
    /(?:\b(?:hospitals?|clinics?|pharmac(?:y|ies)|medical cent(?:er|re)s?|chemist|urgent care|emergency room|aspatal|dawakhana|dawa(?:i)? ki dukaan|medical store)\b|अस्पताल|हॉस्पिटल|दवाखाना|क्लीनिक|दवा की दुकान|मेडिकल स्टोर|হাসপাতাল|ক্লিনিক|ওষুধের দোকান|மருத்துவமனை|ஆஸ்பத்திரி|மருந்தகம்|ఆసుపత్రి|క్లినిక్|మందుల షాప్|रुग्णालय|दवाखाना|मेडिकल दुकान|હોસ્પિટલ|દવાખાનું|ಆಸ್ಪತ್ರೆ|ಹಾಸ್ಪಿಟಲ್|ಮೆಡಿಕಲ್ ಶಾಪ್|ആശുപത്രി|മെഡിക്കൽ ഷോപ്പ്|ਹਸਪਤਾਲ|ਕਲੀਨਿਕ|ہسپتال|اسپتال|دواخانہ)/i;
  const searchCue =
    /(?:\b(?:near(?:by|est)?|closest|find|search|locate|look up|list|show|give|around|within|in\s+[a-z0-9]|map|paas|nazdeek|nazdik|dikhao|batao|kahan)\b|पास|नज़दीक|नजदीक|दिखाओ|बताओ|कहाँ|कहां|খোঁজো|কাছের|அருகில்|దగ్గరలో|जवळ|નજીક|ಹತ್ತಿರ|അടുത്ത്|ਨੇੜੇ|قریب)/i;

  const hasFacilityWord = facilityWord.test(raw);
  const hasSearchCue = searchCue.test(raw);

  const isHospitalQuery =
    hasFacilityWord &&
    (hasSearchCue ||
      /^(?:nearby\s+|nearest\s+|closest\s+)?(?:hospitals?|clinics?|pharmac(?:y|ies)|अस्पताल|हॉस्पिटल|হাসপাতাল|மருத்துவமனை|ఆసుపత్రి)(?:\s+near\s+me)?\??$/i.test(
        raw
      ));

  if (!isHospitalQuery) {
    return {
      isHospitalQuery: false,
      category: "hospital",
      locationQuery: "",
      radiusKm: 10,
      specificFacilityQuery: "",
    };
  }

  let category: CareCategory = "hospital";
  if (/\b(?:pharmac(?:y|ies)|chemist|medical store|dawakhana|dawa(?:i)? ki dukaan)\b|दवा की दुकान|मेडिकल स्टोर|ওষুধের দোকান|மருந்தகம்|మందుల షాప్|మెడికల్|ಮೆಡಿಕಲ್ ಶಾಪ್|മെഡിക്കൽ ഷോപ്പ്|دواخانہ/i.test(raw)) category = "pharmacy";
  else if (/\brehab|physiotherap/i.test(lower)) category = "rehab";
  else if (/\bclinics?\b|क्लीनिक|ক্লিনিক|క్లినిక్|ਕਲੀਨਿਕ/i.test(raw) && !/\bhospitals?\b|अस्पताल|हॉस्पिटल|হাসপাতাল|மருத்துவமனை|ఆసుపత్రి/i.test(raw)) category = "clinic";

  const radiusMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:km|kilometer|kilometre)/i);
  const radiusKm = radiusMatch
    ? Math.max(1, Math.min(50, Math.round(Number(radiusMatch[1]))))
    : 10;

  let locationQuery = "";
  const locPatterns = [
    /\b(?:in|near|around|at|close to|closest to|for)\s+([a-zA-Z0-9,\s.-]{2,70}?)(?:\s*(?:within|\?|$|\.|with\b|please\b))/i,
    /\bto\s+([a-zA-Z0-9,\s.-]{2,60}?)(?:\s*(?:within|\?|$|\.))$/i,
  ];

  for (const re of locPatterns) {
    const m = raw.match(re);
    if (m && m[1]) {
      const candidate = m[1]
        .replace(/\b(me|my location|current location|here|nearby|nearest|map|you)\b/gi, "")
        .replace(/^(the|a|an)\s+/i, "")
        .trim();
      if (candidate.length >= 2 && !/^(hospital|clinic|pharmacy|pharmacies)$/i.test(candidate)) {
        locationQuery = candidate;
        break;
      }
    }
  }

  return {
    isHospitalQuery: true,
    category,
    locationQuery,
    radiusKm,
    specificFacilityQuery: "",
  };
}
