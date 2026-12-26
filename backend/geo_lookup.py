"""Real OpenStreetMap Nominatim + Overpass lookup for verified hospitals,
clinics, pharmacies, and rehab centers.

Pure Python 3.11 standard library only (zero external dependencies).
Never fabricates facilities, addresses, distances, or phone numbers.
"""

from __future__ import annotations

import json
import math
import re
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from typing import Any

USER_AGENT = "MediCardHealthApp/1.0 (https://medixcard.netlify.app)"
_CACHE_LOCK = threading.Lock()
_CACHE: dict[str, tuple[float, dict[str, Any]]] = {}

MEDICAL_TYPES = {
    "hospital", "clinic", "doctors", "pharmacy", "dentist",
    "rehabilitation", "physiotherapist", "centre", "hospice",
    "nursing_home", "laboratory", "optometrist",
}
EXCLUDED_CLASSES = {
    "highway", "railway", "waterway", "natural", "landuse", "boundary", "place",
}
MEDICAL_NAME_RE = re.compile(
    r"\b(hospital|clinic|medical|health|care|pharma|pharmacy|chemist|nursing|"
    r"dispensary|diagnostic|medicare|medicity|apollo|fortis|aiims|manipal|max|"
    r"medanta|lilavati|kokilaben|hinduja|aster|narayana|kims|eye|dental|maternity|"
    r"trauma|ortho|heart|institute of medical)\b",
    re.I,
)


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    d_lat = math.radians(lat2 - lat1)
    d_lng = math.radians(lng2 - lng1)
    a = (
        math.sin(d_lat / 2) ** 2
        + math.cos(math.radians(lat1))
        * math.cos(math.radians(lat2))
        * math.sin(d_lng / 2) ** 2
    )
    return round(2 * r * math.asin(min(1.0, math.sqrt(a))), 2)


def _fetch_json(url: str, data: bytes | None = None, headers: dict[str, str] | None = None, timeout: float = 5.0) -> Any:
    hdrs = {
        "User-Agent": USER_AGENT,
        "Accept": "application/json",
        "Accept-Language": "en",
    }
    if headers:
        hdrs.update(headers)
    req = urllib.request.Request(url, data=data, headers=hdrs, method="POST" if data else "GET")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            if resp.status < 200 or resp.status >= 300:
                return None
            raw = resp.read().decode("utf-8", errors="replace")
            return json.loads(raw)
    except Exception:
        return None


def _pick_phone(tags: dict[str, Any] | None) -> str | None:
    if not tags:
        return None
    for key in ("phone", "contact:phone", "contact:mobile", "mobile", "telephone"):
        val = tags.get(key)
        if val and isinstance(val, str):
            first = val.split(";")[0].strip()
            if len(first) >= 6:
                return first
    return None


def _format_nom_address(item: dict[str, Any]) -> str:
    addr = item.get("address") or {}
    road = f"{addr['house_number']} {addr['road']}" if addr.get("house_number") and addr.get("road") else addr.get("road")
    parts = [
        road,
        addr.get("neighbourhood") or addr.get("suburb") or addr.get("quarter"),
        addr.get("city") or addr.get("town") or addr.get("village") or addr.get("state_district"),
        addr.get("state"),
        addr.get("postcode"),
    ]
    clean = [p for p in parts if p]
    if clean:
        return ", ".join(clean)
    dn = [s.strip() for s in str(item.get("display_name") or "").split(",") if s.strip()]
    return ", ".join(dn[1:5]) or str(item.get("display_name") or "Location verified on OpenStreetMap")


def _format_overpass_address(tags: dict[str, Any]) -> str:
    street = " ".join(p for p in (tags.get("addr:housenumber"), tags.get("addr:street")) if p)
    parts = [
        tags.get("addr:full"),
        street or None,
        tags.get("addr:suburb") or tags.get("addr:neighbourhood"),
        tags.get("addr:city") or tags.get("addr:district"),
        tags.get("addr:state"),
        tags.get("addr:postcode"),
    ]
    clean = [p for p in parts if p]
    return ", ".join(clean) or "Location verified on OpenStreetMap"


def _is_medical_nom(item: dict[str, Any]) -> bool:
    cls = str(item.get("class") or "").lower()
    typ = str(item.get("type") or "").lower()
    name = str(item.get("name") or str(item.get("display_name") or "").split(",")[0]).strip()
    if len(name) < 2 or cls in EXCLUDED_CLASSES:
        return False
    return typ in MEDICAL_TYPES or bool(MEDICAL_NAME_RE.search(name))


def _category_label(typ: str | None, name: str) -> str:
    t = (typ or "").lower()
    if t == "hospital":
        return "Hospital"
    if t == "pharmacy":
        return "Pharmacy"
    if t in ("rehabilitation", "physiotherapist"):
        return "Physical Rehab"
    if t in ("clinic", "doctors"):
        return "Medical Clinic"
    n = name.lower()
    if re.search(r"pharmacy|chemist|medical store", n):
        return "Pharmacy"
    if re.search(r"rehab|physio", n):
        return "Physical Rehab"
    if "clinic" in n:
        return "Medical Clinic"
    return "Healthcare Facility"


def parse_hospital_search_intent(message: str) -> dict[str, Any]:
    raw = (message or "").strip()
    lower = raw.lower()
    facility_re = re.compile(
        r"(?:\b(?:hospitals?|clinics?|pharmac(?:y|ies)|medical cent(?:er|re)s?|chemist|urgent care|emergency room|"
        r"aspatal|dawakhana|dawa(?:i)? ki dukaan|medical store)\b"
        r"|अस्पताल|हॉस्पिटल|दवाखाना|क्लीनिक|दवा की दुकान|मेडिकल स्टोर"
        r"|হাসপাতাল|ক্লিনিক|ওষুধের দোকান"
        r"|மருத்துவமனை|ஆஸ்பத்திரி|மருந்தகம்"
        r"|ఆసుపత్రి|క్లినిక్|మందుల షాప్"
        r"|रुग्णालय|दवाखाना|मेडिकल दुकान"
        r"|હોસ્પિટલ|દવાખાનું"
        r"|ಆಸ್ಪತ್ರೆ|ಹಾಸ್ಪಿಟಲ್|ಮೆಡಿಕಲ್ ಶಾಪ್"
        r"|ആശുപത്രി|മെഡിക്കൽ ഷോപ്പ്"
        r"|ਹਸਪਤਾਲ|ਕਲੀਨਿਕ"
        r"|ہسپتال|اسپتال|دواخانہ)",
        re.I,
    )
    cue_re = re.compile(
        r"(?:\b(?:near(?:by|est)?|closest|find|search|locate|look up|list|show|give|around|within|in\s+[a-z0-9]|map|"
        r"paas|nazdeek|nazdik|dikhao|batao|kahan)\b"
        r"|पास|नज़दीक|नजदीक|दिखाओ|बताओ|कहाँ|कहां|খোঁজো|কাছের|அருகில்|దగ్గరలో|जवळ|નજીક|ಹತ್ತಿರ|അടുത്ത്|ਨੇੜੇ|قریب)",
        re.I,
    )
    short_re = re.compile(
        r"^(?:nearby\s+|nearest\s+|closest\s+)?(?:hospitals?|clinics?|pharmac(?:y|ies)|अस्पताल|हॉस्पिटल|হাসপাতাল|மருத்துவமனை|ఆసుపత్రి)(?:\s+near\s+me)?\??$",
        re.I,
    )

    is_query = bool(facility_re.search(raw) and (cue_re.search(raw) or short_re.match(raw)))
    if not is_query:
        return {
            "isHospitalQuery": False,
            "category": "hospital",
            "locationQuery": "",
            "radiusKm": 10,
        }

    category = "hospital"
    if re.search(r"\b(?:pharmac(?:y|ies)|chemist|medical store|dawakhana|dawa(?:i)? ki dukaan)\b|दवा की दुकान|मेडिकल स्टोर|ওষুধের দোকান|மருந்தகம்|మందుల షాప్|మెడికల్|ಮೆಡಿಕಲ್ ಶಾಪ್|മെഡിക്കൽ ഷോപ്പ്|دواخانہ", raw, re.I):
        category = "pharmacy"
    elif re.search(r"\brehab|physiotherap", lower):
        category = "rehab"
    elif re.search(r"\bclinics?\b|क्लीनिक|ক্লিনিক|క్లినిక్|ਕਲੀਨਿਕ", raw, re.I) and not re.search(r"\bhospitals?\b|अस्पताल|हॉस्पिटल|হাসপাতাল|மருத்துவமனை|ఆసుపత్రి", raw, re.I):
        category = "clinic"

    rad_match = re.search(r"(\d+(?:\.\d+)?)\s*(?:km|kilometer|kilometre)", lower)
    radius_km = max(1, min(50, round(float(rad_match.group(1))))) if rad_match else 10

    location_query = ""
    for pat in (
        re.compile(r"\b(?:in|near|around|at|close to|closest to|for)\s+([a-zA-Z0-9,\s.-]{2,70}?)(?:\s*(?:within|\?|$|\.|with\b|please\b))", re.I),
        re.compile(r"\bto\s+([a-zA-Z0-9,\s.-]{2,60}?)(?:\s*(?:within|\?|$|\.))", re.I),
    ):
        m = pat.search(raw)
        if m and m.group(1):
            cand = re.sub(r"\b(me|my location|current location|here|nearby|nearest|map|you)\b", "", m.group(1), flags=re.I)
            cand = re.sub(r"^(the|a|an)\s+", "", cand.strip(), flags=re.I).strip()
            if len(cand) >= 2 and not re.match(r"^(hospital|clinic|pharmacy|pharmacies)$", cand, re.I):
                location_query = cand
                break

    return {
        "isHospitalQuery": True,
        "category": category,
        "locationQuery": location_query,
        "radiusKm": radius_km,
    }


def find_nearby_facilities(
    query: str = "",
    lat: float | None = None,
    lng: float | None = None,
    category: str = "hospital",
    radius_km: int = 10,
    limit: int = 6,
) -> dict[str, Any]:
    clean_query = (query or "").strip()
    radius_km = max(1, min(50, int(radius_km or 10)))
    limit = max(1, min(20, int(limit or 6)))
    cat = category if category in ("hospital", "clinic", "pharmacy", "rehab", "all") else "hospital"

    cache_key = f"{clean_query.lower()}|{round(lat, 3) if lat is not None else ''}|{round(lng, 3) if lng is not None else ''}|{cat}|{radius_km}"
    with _CACHE_LOCK:
        hit = _CACHE.get(cache_key)
        if hit and hit[0] > time.time():
            res = dict(hit[1])
            res["facilities"] = res["facilities"][:limit]
            return res

    center: tuple[float, float] | None = (
        (float(lat), float(lng))
        if isinstance(lat, (int, float)) and isinstance(lng, (int, float))
        and math.isfinite(lat) and math.isfinite(lng)
        and abs(lat) <= 90 and abs(lng) <= 180
        else None
    )
    resolved_label = clean_query or "Selected area"
    candidates: list[dict[str, Any]] = []

    if clean_query:
        geo_url = (
            "https://nominatim.openstreetmap.org/search?"
            + urllib.parse.urlencode({
                "q": clean_query,
                "format": "json",
                "addressdetails": "1",
                "extratags": "1",
                "limit": "5",
            })
        )
        geo_rows = _fetch_json(geo_url, timeout=5.0)
        if isinstance(geo_rows, list) and geo_rows:
            top = geo_rows[0]
            try:
                center = (float(top["lat"]), float(top["lon"]))
                resolved_label = ", ".join(
                    [s.strip() for s in str(top.get("display_name") or "").split(",")[:3] if s.strip()]
                ) or clean_query
            except Exception:
                center = None
            if center:
                for item in geo_rows:
                    if not _is_medical_nom(item):
                        continue
                    try:
                        ilat, ilng = float(item["lat"]), float(item["lon"])
                    except Exception:
                        continue
                    name = str(item.get("name") or str(item.get("display_name") or "").split(",")[0]).strip()
                    candidates.append({
                        "id": f"nom-{item.get('place_id') or f'{ilat}-{ilng}'}",
                        "name": name,
                        "category": _category_label(item.get("type"), name),
                        "address": _format_nom_address(item),
                        "location": {"lat": ilat, "lng": ilng},
                        "distanceKm": haversine_km(center[0], center[1], ilat, ilng),
                        "phone": _pick_phone(item.get("extratags")),
                        "source": "openstreetmap",
                    })

    if not center:
        return {
            "ok": False,
            "query": clean_query,
            "resolvedAreaLabel": clean_query or "Unknown location",
            "center": None,
            "radiusKm": radius_km,
            "facilities": [],
            "notice": (
                f'Could not reach map lookup for "{clean_query}" right now. '
                "Open Care Network Map (/care-network) to search directly or widen your query."
                if clean_query
                else "Enter a city, neighborhood, pincode, or tap Use My GPS to locate real nearby hospitals."
            ),
        }

    lat_delta = radius_km / 111.32
    lng_delta = radius_km / (111.32 * max(0.2, math.cos(math.radians(center[0]))))
    viewbox = f"{center[1] - lng_delta:.5f},{center[0] + lat_delta:.5f},{center[1] + lng_delta:.5f},{center[0] - lat_delta:.5f}"
    term = {"pharmacy": "pharmacy", "rehab": "physiotherapy", "clinic": "clinic"}.get(cat, "hospital")

    bounded_url = (
        "https://nominatim.openstreetmap.org/search?"
        + urllib.parse.urlencode({
            "q": term,
            "viewbox": viewbox,
            "bounded": "1",
            "format": "json",
            "addressdetails": "1",
            "extratags": "1",
            "limit": "15",
        })
    )
    rows = _fetch_json(bounded_url, timeout=5.0)
    if isinstance(rows, list):
        for item in rows:
            if not _is_medical_nom(item):
                continue
            try:
                ilat, ilng = float(item["lat"]), float(item["lon"])
            except Exception:
                continue
            dist = haversine_km(center[0], center[1], ilat, ilng)
            if dist > radius_km * 1.6:
                continue
            name = str(item.get("name") or str(item.get("display_name") or "").split(",")[0]).strip()
            candidates.append({
                "id": f"nom-{item.get('place_id') or f'{ilat}-{ilng}'}",
                "name": name,
                "category": _category_label(item.get("type"), name),
                "address": _format_nom_address(item),
                "location": {"lat": ilat, "lng": ilng},
                "distanceKm": dist,
                "phone": _pick_phone(item.get("extratags")),
                "source": "openstreetmap",
            })

    # Also query Overpass API for richer tags/phones
    amenity = {"pharmacy": "pharmacy", "rehab": "clinic|doctors|rehabilitation", "clinic": "clinic|doctors|hospital"}.get(cat, "hospital|clinic")
    radius_m = int(min(radius_km, 25) * 1000)
    overpass_ql = (
        f'[out:json][timeout:4];(node["amenity"~"{amenity}"](around:{radius_m},{center[0]:.5f},{center[1]:.5f});'
        f'way["amenity"~"{amenity}"](around:{radius_m},{center[0]:.5f},{center[1]:.5f}););out center 20;'
    )
    ov_data = _fetch_json(
        "https://overpass-api.de/api/interpreter",
        data=urllib.parse.urlencode({"data": overpass_ql}).encode("utf-8"),
        headers={"Content-Type": "application/x-www-form-urlencoded"},
        timeout=4.0,
    )
    if isinstance(ov_data, dict) and isinstance(ov_data.get("elements"), list):
        for el in ov_data["elements"]:
            tags = el.get("tags") or {}
            name = str(tags.get("name") or tags.get("name:en") or "").strip()
            elat = el.get("lat") if el.get("lat") is not None else (el.get("center") or {}).get("lat")
            elng = el.get("lon") if el.get("lon") is not None else (el.get("center") or {}).get("lon")
            if not name or elat is None or elng is None:
                continue
            candidates.append({
                "id": f"ov-{el.get('type')}-{el.get('id')}",
                "name": name,
                "category": _category_label(tags.get("amenity") or tags.get("healthcare"), name),
                "address": _format_overpass_address(tags),
                "location": {"lat": float(elat), "lng": float(elng)},
                "distanceKm": haversine_km(center[0], center[1], float(elat), float(elng)),
                "phone": _pick_phone(tags),
                "source": "openstreetmap",
            })

    # Deduplicate by normalized name + proximity
    deduped: list[dict[str, Any]] = []
    for item in candidates:
        norm = re.sub(r"[^a-z0-9]+", "", item["name"].lower())
        match_idx = -1
        for idx, ex in enumerate(deduped):
            ex_norm = re.sub(r"[^a-z0-9]+", "", ex["name"].lower())
            if ex_norm == norm and haversine_km(
                ex["location"]["lat"], ex["location"]["lng"],
                item["location"]["lat"], item["location"]["lng"],
            ) < 0.35:
                match_idx = idx
                break
        if match_idx == -1:
            deduped.append(item)
        else:
            ex = deduped[match_idx]
            ex["phone"] = ex.get("phone") or item.get("phone")
            if len(item["address"]) > len(ex["address"]):
                ex["address"] = item["address"]

    deduped.sort(key=lambda x: x["distanceKm"])
    result = {
        "ok": True,
        "query": clean_query,
        "resolvedAreaLabel": resolved_label,
        "center": {"lat": center[0], "lng": center[1]},
        "radiusKm": radius_km,
        "facilities": deduped[:20],
        "notice": (
            f"No verified OpenStreetMap {cat} listings found within {radius_km} km of {resolved_label}."
            if not deduped
            else None
        ),
    }

    with _CACHE_LOCK:
        _CACHE[cache_key] = (time.time() + 300, result)
        if len(_CACHE) > 100:
            oldest = next(iter(_CACHE))
            _CACHE.pop(oldest, None)

    out = dict(result)
    out["facilities"] = result["facilities"][:limit]
    return out
