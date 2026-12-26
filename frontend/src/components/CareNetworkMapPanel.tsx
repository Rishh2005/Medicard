"use client";

import {
  Building2,
  Compass,
  ExternalLink,
  LocateFixed,
  MapPin,
  Minus,
  Navigation,
  Phone,
  Plus,
  Search,
  X,
} from "lucide-react";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CareCategory, LocationSuggestion, RealCareFacility } from "@/lib/server/careNetworkLookup";

export interface SelectedFacility {
  id: string;
  name: string;
  address: string;
  location: { lat: number; lng: number };
  phone?: string;
  distanceKm?: number;
  category?: string;
  rating?: number;
}

const DEFAULT_CENTER = { lat: 20.5937, lng: 78.9629 };
const DEFAULT_ZOOM = 5;

const CARE_CATEGORIES: Array<{ id: Exclude<CareCategory, "all">; label: string }> = [
  { id: "hospital", label: "Hospitals" },
  { id: "clinic", label: "Medical Clinics" },
  { id: "pharmacy", label: "Pharmacies" },
  { id: "rehab", label: "Physical Rehab" },
];

interface RouteSummary {
  facilityName: string;
  distanceKm: string;
  durationMins: number;
  estimated: boolean;
  coordinates: Array<[number, number]>;
}

const TILE_SIZE = 256;

function latLngToWorld(lat: number, lng: number, zoom: number): { x: number; y: number } {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const clampedLat = Math.max(-85.0511, Math.min(85.0511, lat));
  const sinLat = Math.sin((clampedLat * Math.PI) / 180);
  const x = ((lng + 180) / 360) * scale;
  const y = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale;
  return { x, y };
}

function worldToLatLng(x: number, y: number, zoom: number): { lat: number; lng: number } {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const lng = (x / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / scale;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return {
    lat: Math.max(-85.05, Math.min(85.05, lat)),
    lng: ((lng + 540) % 360) - 180,
  };
}

function computeFitView(
  points: Array<{ lat: number; lng: number }>,
  width: number,
  height: number
): { center: { lat: number; lng: number }; zoom: number } {
  if (points.length === 0) return { center: DEFAULT_CENTER, zoom: DEFAULT_ZOOM };
  if (points.length === 1) return { center: points[0], zoom: 14 };

  let minLat = 90;
  let maxLat = -90;
  let minLng = 180;
  let maxLng = -180;

  for (const p of points) {
    if (p.lat < minLat) minLat = p.lat;
    if (p.lat > maxLat) maxLat = p.lat;
    if (p.lng < minLng) minLng = p.lng;
    if (p.lng > maxLng) maxLng = p.lng;
  }

  const center = { lat: (minLat + maxLat) / 2, lng: (minLng + maxLng) / 2 };
  const padW = Math.max(180, width - 90);
  const padH = Math.max(160, height - 90);

  for (let z = 15; z >= 4; z -= 1) {
    const nw = latLngToWorld(maxLat, minLng, z);
    const se = latLngToWorld(minLat, maxLng, z);
    const spanX = Math.abs(se.x - nw.x);
    const spanY = Math.abs(se.y - nw.y);
    if (spanX <= padW && spanY <= padH) {
      return { center, zoom: z };
    }
  }
  return { center, zoom: 11 };
}

function OsmInteractiveMap({
  center,
  zoom,
  referenceCenter,
  facilities,
  selected,
  routeCoords,
  routing,
  pannedSinceSearch,
  onPanZoomChange,
  onSelectFacility,
  onSearchHere,
  onRouteFacility,
  onAttachFacility,
  onScheduleFacility,
}: {
  center: { lat: number; lng: number };
  zoom: number;
  referenceCenter: { lat: number; lng: number } | null;
  facilities: RealCareFacility[];
  selected: RealCareFacility | null;
  routeCoords: Array<[number, number]>;
  routing: boolean;
  pannedSinceSearch: boolean;
  onPanZoomChange: (nextCenter: { lat: number; lng: number }, nextZoom: number, fromUserPan: boolean) => void;
  onSelectFacility: (facility: RealCareFacility | null) => void;
  onSearchHere: () => void;
  onRouteFacility: (facility: RealCareFacility) => void;
  onAttachFacility: (facility: SelectedFacility) => void;
  onScheduleFacility?: (facility: SelectedFacility) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 640, height: 440 });
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    startWorldX: number;
    startWorldY: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize({ width: rect.width, height: rect.height });
      }
    };
    measure();
    if (typeof ResizeObserver !== "undefined") {
      const obs = new ResizeObserver(measure);
      obs.observe(el);
      return () => obs.disconnect();
    }
    return undefined;
  }, []);

  const centerWorld = useMemo(
    () => latLngToWorld(center.lat, center.lng, zoom),
    [center.lat, center.lng, zoom]
  );

  const viewOriginX = centerWorld.x - size.width / 2;
  const viewOriginY = centerWorld.y - size.height / 2;

  const tiles = useMemo(() => {
    const maxTileIdx = Math.pow(2, zoom);
    const minTx = Math.floor(viewOriginX / TILE_SIZE);
    const maxTx = Math.floor((viewOriginX + size.width) / TILE_SIZE);
    const minTy = Math.max(0, Math.floor(viewOriginY / TILE_SIZE));
    const maxTy = Math.min(maxTileIdx - 1, Math.floor((viewOriginY + size.height) / TILE_SIZE));
    const list: Array<{ key: string; url: string; fallbackUrl: string; left: number; top: number }> = [];
    for (let tx = minTx; tx <= maxTx; tx += 1) {
      const wrappedX = ((tx % maxTileIdx) + maxTileIdx) % maxTileIdx;
      for (let ty = minTy; ty <= maxTy; ty += 1) {
        list.push({
          key: `${zoom}-${tx}-${ty}`,
          url: `https://basemaps.cartocdn.com/rastertiles/voyager/${zoom}/${wrappedX}/${ty}.png`,
          fallbackUrl: `https://tile.openstreetmap.org/${zoom}/${wrappedX}/${ty}.png`,
          left: Math.round(tx * TILE_SIZE - viewOriginX),
          top: Math.round(ty * TILE_SIZE - viewOriginY),
        });
      }
    }
    return list;
  }, [size.height, size.width, viewOriginX, viewOriginY, zoom]);

  const toScreen = useCallback(
    (lat: number, lng: number) => {
      const pt = latLngToWorld(lat, lng, zoom);
      return {
        x: pt.x - viewOriginX,
        y: pt.y - viewOriginY,
      };
    },
    [viewOriginX, viewOriginY, zoom]
  );

  const polylinePoints = useMemo(() => {
    if (routeCoords.length < 2) return "";
    return routeCoords
      .map(([lng, lat]) => {
        const pt = toScreen(lat, lng);
        return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
      })
      .join(" ");
  }, [routeCoords, toScreen]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button, a, .osm-pin-card")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      startWorldX: centerWorld.x,
      startWorldY: centerWorld.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || !drag.active) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
      drag.moved = true;
    }
    const nextWorldX = drag.startWorldX - dx;
    const nextWorldY = drag.startWorldY - dy;
    const nextCenter = worldToLatLng(nextWorldX, nextWorldY, zoom);
    onPanZoomChange(nextCenter, zoom, true);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (drag && !drag.moved) {
      onSelectFacility(null);
    }
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const refPos = referenceCenter ? toScreen(referenceCenter.lat, referenceCenter.lng) : null;

  return (
    <div
      ref={containerRef}
      className="osm-map-stage"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      role="region"
      aria-label="Interactive nearby hospitals map"
    >
      <div className="osm-tile-layer" aria-hidden="true">
        {tiles.map((t) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={t.key}
            src={t.url}
            alt=""
            draggable={false}
            referrerPolicy="no-referrer"
            style={{ left: t.left, top: t.top, width: TILE_SIZE, height: TILE_SIZE }}
            onError={(ev) => {
              const img = ev.currentTarget;
              if (img.dataset.fallbackApplied) return;
              img.dataset.fallbackApplied = "1";
              img.src = t.fallbackUrl;
            }}
          />
        ))}
      </div>

      {polylinePoints && (
        <svg className="osm-route-svg" width={size.width} height={size.height} aria-hidden="true">
          <polyline
            points={polylinePoints}
            fill="none"
            stroke="#0284c7"
            strokeWidth="6"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.35"
          />
          <polyline
            points={polylinePoints}
            fill="none"
            stroke="#38bdf8"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}

      {refPos && (
        <div
          className="osm-pin origin"
          style={{ left: refPos.x, top: refPos.y }}
          title="Search / GPS center"
        >
          <span className="osm-origin-dot" />
        </div>
      )}

      {facilities.map((facility, idx) => {
        const pos = toScreen(facility.location.lat, facility.location.lng);
        if (pos.x < -30 || pos.x > size.width + 30 || pos.y < -30 || pos.y > size.height + 30) {
          return null;
        }
        const isSelected = selected?.id === facility.id;
        return (
          <button
            key={facility.id}
            type="button"
            className={`osm-pin facility ${isSelected ? "active" : ""}`}
            style={{ left: pos.x, top: pos.y }}
            onClick={(ev) => {
              ev.stopPropagation();
              onSelectFacility(facility);
            }}
            title={`${facility.name} (${facility.distanceKm} km)`}
          >
            <span>{idx + 1}</span>
          </button>
        );
      })}

      <div className="osm-zoom-controls">
        <button
          type="button"
          aria-label="Zoom in"
          onClick={() => onPanZoomChange(center, Math.min(18, zoom + 1), false)}
        >
          <Plus size={15} />
        </button>
        <button
          type="button"
          aria-label="Zoom out"
          onClick={() => onPanZoomChange(center, Math.max(3, zoom - 1), false)}
        >
          <Minus size={15} />
        </button>
      </div>

      {pannedSinceSearch && (
        <button type="button" className="osm-search-area-btn" onClick={onSearchHere}>
          <Compass size={14} /> Search this map area
        </button>
      )}

      {selected && (
        <div className="osm-pin-card" role="dialog" aria-label={selected.name}>
          <div className="osm-pin-card-head">
            <div>
              <strong>{selected.name}</strong>
              <small>
                {selected.category} · {selected.distanceKm} km away
              </small>
            </div>
            <button
              type="button"
              className="osm-pin-close"
              onClick={() => onSelectFacility(null)}
              aria-label="Close hospital card"
            >
              <X size={14} />
            </button>
          </div>
          <p>{selected.address}</p>
          {selected.phone && (
            <p className="osm-pin-phone">
              <Phone size={12} />{" "}
              <a href={`tel:${selected.phone}`}>{selected.phone}</a>
            </p>
          )}
          <div className="osm-pin-actions">
            <button
              type="button"
              className="secondary-button"
              disabled={routing}
              onClick={() => onRouteFacility(selected)}
            >
              <Navigation size={12} /> {routing ? "Routing…" : "Route"}
            </button>
            <button
              type="button"
              className="secondary-button"
              onClick={() =>
                onAttachFacility({
                  id: selected.id,
                  name: selected.name,
                  address: selected.address,
                  location: selected.location,
                  phone: selected.phone,
                  distanceKm: selected.distanceKm,
                  category: selected.category,
                })
              }
            >
              Attach
            </button>
            {onScheduleFacility && (
              <button
                type="button"
                className="primary-button"
                onClick={() =>
                  onScheduleFacility({
                    id: selected.id,
                    name: selected.name,
                    address: selected.address,
                    location: selected.location,
                    phone: selected.phone,
                    distanceKm: selected.distanceKm,
                    category: selected.category,
                  })
                }
              >
                Schedule
              </button>
            )}
            <a
              className="secondary-button"
              href={`https://www.google.com/maps/dir/?api=1&origin=${referenceCenter?.lat ?? center.lat},${referenceCenter?.lng ?? center.lng}&destination=${selected.location.lat},${selected.location.lng}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ExternalLink size={12} /> Google Maps
            </a>
            <a
              className="secondary-button"
              href={`https://www.openstreetmap.org/directions?from=${referenceCenter?.lat ?? center.lat},${referenceCenter?.lng ?? center.lng}&to=${selected.location.lat},${selected.location.lng}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ExternalLink size={12} /> OSM
            </a>
          </div>
        </div>
      )}

      <div className="osm-attribution">© OpenStreetMap · CARTO</div>
    </div>
  );
}

export function CareNetworkMapPanel({
  initialQuery = "",
  initialCategory = "hospital",
  autoLocate = false,
  onAttachFacility,
  onScheduleFacility,
}: {
  mapsApiKey?: string;
  initialQuery?: string;
  initialCategory?: Exclude<CareCategory, "all">;
  autoLocate?: boolean;
  onAttachFacility: (facility: SelectedFacility) => void;
  onScheduleFacility?: (facility: SelectedFacility) => void;
}) {
  const [areaInput, setAreaInput] = useState(initialQuery);
  const [customQuery, setCustomQuery] = useState("");
  const [radiusKm, setRadiusKm] = useState(10);
  const [category, setCategory] = useState<Exclude<CareCategory, "all">>(initialCategory);
  const [suggestions, setSuggestions] = useState<LocationSuggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const [mapCenter, setMapCenter] = useState<{ lat: number; lng: number }>(DEFAULT_CENTER);
  const [mapZoom, setMapZoom] = useState(DEFAULT_ZOOM);
  const [referenceCenter, setReferenceCenter] = useState<{ lat: number; lng: number } | null>(null);
  const [resolvedLabel, setResolvedLabel] = useState("");
  const [facilities, setFacilities] = useState<RealCareFacility[]>([]);
  const [selected, setSelected] = useState<RealCareFacility | null>(null);
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);

  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [routing, setRouting] = useState(false);
  const [pannedSinceSearch, setPannedSinceSearch] = useState(false);
  const [mapNotice, setMapNotice] = useState("");

  const suppressSuggestRef = useRef(false);
  const lastInitialRunRef = useRef("");

  const executeFacilityLookup = useCallback(
    async (opts: {
      query?: string;
      lat?: number;
      lng?: number;
      overrideCategory?: Exclude<CareCategory, "all">;
      overrideRadiusKm?: number;
      overrideKeyword?: string;
    }) => {
      const activeCategory = opts.overrideCategory ?? category;
      const activeRadius = opts.overrideRadiusKm ?? radiusKm;
      const activeKeyword = opts.overrideKeyword ?? customQuery;
      const queryText = (opts.query ?? "").trim();

      if (!queryText && (opts.lat === undefined || opts.lng === undefined)) {
        setMapNotice("Write a city, area, pincode, or hospital name, or tap Use My GPS.");
        return;
      }

      setSearching(true);
      setMapNotice("");
      setSelected(null);
      setRouteSummary(null);
      setShowSuggestions(false);
      setPannedSinceSearch(false);

      try {
        const params = new URLSearchParams();
        if (queryText) params.set("q", queryText);
        if (typeof opts.lat === "number" && typeof opts.lng === "number") {
          params.set("lat", opts.lat.toFixed(6));
          params.set("lng", opts.lng.toFixed(6));
        }
        params.set("type", activeCategory);
        params.set("radiusKm", String(activeRadius));
        if (activeKeyword.trim()) params.set("keyword", activeKeyword.trim());

        const res = await fetch(`/api/v1/care-network/nearby?${params.toString()}`, {
          cache: "no-store",
        });
        const data = (await res.json()) as {
          ok?: boolean;
          resolvedAreaLabel?: string;
          center?: { lat: number; lng: number } | null;
          facilities?: RealCareFacility[];
          notice?: string;
        };

        const found = Array.isArray(data.facilities) ? data.facilities : [];
        setFacilities(found);
        setResolvedLabel(data.resolvedAreaLabel || queryText);

        if (data.center) {
          setReferenceCenter(data.center);
          const pts = [data.center, ...found.slice(0, 8).map((f) => f.location)];
          const view = computeFitView(pts, 640, 440);
          setMapCenter(view.center);
          setMapZoom(pts.length > 1 ? view.zoom : 13);
        }

        if (data.notice) {
          setMapNotice(data.notice);
        } else if (found.length > 0) {
          setMapNotice(
            `Showing ${found.length} verified ${
              CARE_CATEGORIES.find((c) => c.id === activeCategory)?.label.toLowerCase() ||
              "facilities"
            } near ${data.resolvedAreaLabel || queryText || "your location"} (within ${activeRadius} km).`
          );
        }
      } catch {
        setMapNotice("Could not reach the map directory right now. Please check your connection and try again.");
      } finally {
        setSearching(false);
      }
    },
    [category, customQuery, radiusKm]
  );

  useEffect(() => {
    const trimmed = areaInput.trim();
    if (suppressSuggestRef.current) {
      suppressSuggestRef.current = false;
      return;
    }
    if (trimmed.length < 2) {
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/v1/care-network/nearby?suggest=1&q=${encodeURIComponent(trimmed)}`,
          { cache: "no-store" }
        );
        const data = (await res.json()) as { suggestions?: LocationSuggestion[] };
        if (!cancelled && Array.isArray(data.suggestions)) {
          setSuggestions(data.suggestions);
          setShowSuggestions(data.suggestions.length > 0);
        }
      } catch {
        if (!cancelled) setSuggestions([]);
      }
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [areaInput]);

  const handleUseMyGps = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setMapNotice("GPS location is not supported in this browser. Type your city or area instead.");
      return;
    }
    setLocating(true);
    setMapNotice("Getting your current location…");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        suppressSuggestRef.current = true;
        setAreaInput("");
        void executeFacilityLookup({ lat: coords.lat, lng: coords.lng });
      },
      () => {
        setLocating(false);
        setMapNotice(
          "Location access was declined or unavailable. Write your city, neighborhood, or pincode above to find nearby hospitals."
        );
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
    );
  }, [executeFacilityLookup]);

  useEffect(() => {
    const key = `${initialQuery}|${initialCategory}|${autoLocate ? 1 : 0}`;
    if (lastInitialRunRef.current === key) return;
    lastInitialRunRef.current = key;

    setCategory(initialCategory);
    if (initialQuery.trim()) {
      suppressSuggestRef.current = true;
      setAreaInput(initialQuery.trim());
      void executeFacilityLookup({
        query: initialQuery.trim(),
        overrideCategory: initialCategory,
      });
    } else if (autoLocate) {
      handleUseMyGps();
    }
  }, [autoLocate, executeFacilityLookup, handleUseMyGps, initialCategory, initialQuery]);

  const handleComputeRoute = useCallback(
    async (facility: RealCareFacility) => {
      const origin = referenceCenter || mapCenter;
      setRouting(true);
      setMapNotice("");
      try {
        const params = new URLSearchParams({
          originLat: origin.lat.toFixed(6),
          originLng: origin.lng.toFixed(6),
          destLat: facility.location.lat.toFixed(6),
          destLng: facility.location.lng.toFixed(6),
        });
        const res = await fetch(`/api/v1/care-network/route?${params.toString()}`, {
          cache: "no-store",
        });
        const data = (await res.json()) as {
          distanceKm?: number;
          durationMins?: number;
          coordinates?: Array<[number, number]>;
          estimated?: boolean;
        };
        const coords = Array.isArray(data.coordinates) ? data.coordinates : [];
        setRouteSummary({
          facilityName: facility.name,
          distanceKm: String(data.distanceKm ?? facility.distanceKm),
          durationMins: data.durationMins ?? Math.max(2, Math.round(facility.distanceKm * 3)),
          estimated: Boolean(data.estimated),
          coordinates: coords,
        });
        const view = computeFitView([origin, facility.location], 640, 440);
        setMapCenter(view.center);
        setMapZoom(view.zoom);
      } catch {
        setMapNotice("Could not calculate route right now.");
      } finally {
        setRouting(false);
      }
    },
    [mapCenter, referenceCenter]
  );

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    setShowSuggestions(false);
    if (areaInput.trim()) {
      void executeFacilityLookup({ query: areaInput.trim() });
    } else if (referenceCenter) {
      void executeFacilityLookup({ lat: referenceCenter.lat, lng: referenceCenter.lng });
    } else {
      void executeFacilityLookup({ lat: mapCenter.lat, lng: mapCenter.lng });
    }
  }

  return (
    <article className="panel full-span-panel" id="care-map">
      <div className="panel-heading">
        <div className="icon-tile green">
          <MapPin size={18} />
        </div>
        <div>
          <h3>Care network facility map</h3>
          <p>
            Write any city, area, pincode, or hospital name directly below—or tap Use My GPS—to see verified nearby hospitals, clinics, and pharmacies on the live map.
          </p>
        </div>
      </div>

      <div className="map-panel-body">
        <form className="map-controls-grid" onSubmit={handleFormSubmit}>
          <div className="autocomplete-wrap">
            <label className="field-label" htmlFor="map-area-autocomplete">
              Write city, neighborhood, pincode, or hospital
            </label>
            <div className="inline-form">
              <input
                id="map-area-autocomplete"
                placeholder="e.g., Bandra Mumbai, Connaught Place Delhi, 400050…"
                value={areaInput}
                onChange={(e) => setAreaInput(e.target.value)}
                onFocus={() => suggestions.length > 0 && setShowSuggestions(true)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setShowSuggestions(false);
                }}
              />
              <button
                type="button"
                className="secondary-button"
                disabled={locating || searching}
                onClick={handleUseMyGps}
                title="Use my device GPS"
              >
                <LocateFixed size={14} />
                <span>{locating ? "Locating…" : "GPS"}</span>
              </button>
            </div>
            {showSuggestions && suggestions.length > 0 && (
              <ul className="autocomplete-dropdown" role="listbox">
                {suggestions.map((s) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => {
                        suppressSuggestRef.current = true;
                        setAreaInput(s.label);
                        setShowSuggestions(false);
                        void executeFacilityLookup({
                          query: s.label,
                          lat: s.location.lat,
                          lng: s.location.lng,
                        });
                      }}
                    >
                      <MapPin size={13} />
                      <span>{s.label}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="facility-search-form">
            <label className="field-label" htmlFor="facility-query-input">
              Specialty or facility filter (optional)
            </label>
            <div className="inline-form">
              <input
                id="facility-query-input"
                placeholder="e.g., heart, eye, 24 hour pharmacy…"
                value={customQuery}
                onChange={(e) => setCustomQuery(e.target.value)}
              />
              <select
                className="map-radius-select"
                value={radiusKm}
                onChange={(e) => setRadiusKm(Number(e.target.value))}
                aria-label="Search radius"
              >
                <option value={5}>5 km</option>
                <option value={10}>10 km</option>
                <option value={25}>25 km</option>
              </select>
              <button type="submit" className="primary-button" disabled={searching}>
                <Search size={14} />
                <span>{searching ? "Searching…" : "Find"}</span>
              </button>
            </div>
          </div>
        </form>

        <div className="chip-row">
          {CARE_CATEGORIES.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`filter-chip ${category === item.id ? "active" : ""}`}
              onClick={() => {
                setCategory(item.id);
                if (areaInput.trim()) {
                  void executeFacilityLookup({
                    query: areaInput.trim(),
                    overrideCategory: item.id,
                  });
                } else if (referenceCenter) {
                  void executeFacilityLookup({
                    lat: referenceCenter.lat,
                    lng: referenceCenter.lng,
                    overrideCategory: item.id,
                  });
                }
              }}
            >
              {item.label}
            </button>
          ))}
          {resolvedLabel && (
            <span className="map-area-badge">
              Area: <b>{resolvedLabel}</b>
            </span>
          )}
        </div>

        {mapNotice && <p className="muted map-notice">{mapNotice}</p>}

        <div className="map-layout-split">
          <div className="map-canvas-frame">
            <OsmInteractiveMap
              center={mapCenter}
              zoom={mapZoom}
              referenceCenter={referenceCenter}
              facilities={facilities}
              selected={selected}
              routeCoords={routeSummary?.coordinates ?? []}
              routing={routing}
              pannedSinceSearch={pannedSinceSearch}
              onPanZoomChange={(nextCenter, nextZoom, fromUserPan) => {
                setMapCenter(nextCenter);
                setMapZoom(nextZoom);
                if (fromUserPan) setPannedSinceSearch(true);
              }}
              onSelectFacility={(fac) => setSelected(fac)}
              onSearchHere={() => {
                void executeFacilityLookup({ lat: mapCenter.lat, lng: mapCenter.lng });
              }}
              onRouteFacility={(fac) => void handleComputeRoute(fac)}
              onAttachFacility={onAttachFacility}
              onScheduleFacility={onScheduleFacility}
            />
          </div>

          <div className="facility-list-pane">
            {routeSummary && (
              <div className="result-box route-summary-box">
                <div className="result-title">
                  <Navigation size={14} />
                  <b>Route to {routeSummary.facilityName}</b>
                </div>
                <p>
                  {routeSummary.distanceKm} km · approx. {routeSummary.durationMins} min drive
                </p>
                <small>
                  {routeSummary.estimated
                    ? "Straight-line estimate from map center."
                    : "Non-emergency driving route from search origin."}
                </small>
              </div>
            )}

            {facilities.length === 0 ? (
              <div className="empty-state-box">
                <Building2 size={18} />
                <p>
                  {searching
                    ? "Looking up real facilities on OpenStreetMap…"
                    : "Write your city, neighborhood, pincode, or tap GPS above to list real hospitals and clinics on the map."}
                </p>
              </div>
            ) : (
              <ul className="facility-results">
                {facilities.map((facility, idx) => (
                  <li
                    key={facility.id}
                    className={`facility-card ${selected?.id === facility.id ? "selected" : ""}`}
                  >
                    <div className="facility-card-main">
                      <div className="facility-title-row">
                        <span className="facility-num-badge">{idx + 1}</span>
                        <b>{facility.name}</b>
                      </div>
                      <small>
                        {facility.category} · <strong>{facility.distanceKm} km</strong> away
                      </small>
                      <small>{facility.address}</small>
                      {facility.phone && (
                        <small>
                          <a href={`tel:${facility.phone}`} className="facility-phone-link">
                            {facility.phone}
                          </a>
                        </small>
                      )}
                    </div>
                    <div className="facility-card-actions">
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => {
                          setSelected(facility);
                          setMapCenter(facility.location);
                          setMapZoom(15);
                        }}
                      >
                        Focus
                      </button>
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => void handleComputeRoute(facility)}
                        disabled={routing}
                      >
                        Route
                      </button>
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() =>
                          onAttachFacility({
                            id: facility.id,
                            name: facility.name,
                            address: facility.address,
                            location: facility.location,
                            phone: facility.phone,
                            distanceKm: facility.distanceKm,
                            category: facility.category,
                          })
                        }
                      >
                        Attach
                      </button>
                      {onScheduleFacility && (
                        <button
                          type="button"
                          className="primary-button"
                          onClick={() =>
                            onScheduleFacility({
                              id: facility.id,
                              name: facility.name,
                              address: facility.address,
                              location: facility.location,
                              phone: facility.phone,
                              distanceKm: facility.distanceKm,
                              category: facility.category,
                            })
                          }
                        >
                          Schedule
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
