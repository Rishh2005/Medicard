"use client";

import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from "@vis.gl/react-google-maps";
import { Building2, MapPin, Navigation, Search } from "lucide-react";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { dispatchGmpQuotaIfApplicable } from "./QuotaBanner";

export interface SelectedFacility {
  id: string;
  name: string;
  address: string;
  location: { lat: number; lng: number };
  phone?: string;
  rating?: number;
}

const DEFAULT_CENTER = { lat: 37.7749, lng: -122.4194 };

const CARE_CATEGORIES = [
  { id: "clinic", label: "Medical Clinics", query: "outpatient medical clinic" },
  { id: "hospital", label: "Hospitals", query: "general hospital" },
  { id: "pharmacy", label: "Pharmacies", query: "pharmacy" },
  { id: "rehab", label: "Physical Rehab", query: "physical therapy rehabilitation center" },
] as const;

interface RouteSummary {
  facilityName: string;
  distanceKm: string;
  durationMins: number;
}

interface MapsLatLng {
  lat: () => number;
  lng: () => number;
}

interface MapsPlaceDetails {
  id?: string;
  displayName?: string | null;
  formattedAddress?: string | null;
  location?: MapsLatLng | null;
  viewport?: unknown;
  nationalPhoneNumber?: string | null;
  rating?: number | null;
  fetchFields: (opts: { fields: string[] }) => Promise<void>;
}

interface MapsAutocompleteSuggestion {
  placePrediction?: {
    placeId?: string;
    text: { text: string };
    toPlace: () => MapsPlaceDetails;
  } | null;
}

interface MapsPolyline {
  setMap: (m: unknown) => void;
  setOptions: (opts: Record<string, unknown>) => void;
}

function CareNetworkMapInner({
  onAttachFacility,
  onScheduleFacility,
}: {
  onAttachFacility: (facility: SelectedFacility) => void;
  onScheduleFacility?: (facility: SelectedFacility) => void;
}) {
  const map = useMap();
  const placesLib = useMapsLibrary("places");
  const routesLib = useMapsLibrary("routes");

  const [areaInput, setAreaInput] = useState("");
  const [suggestions, setSuggestions] = useState<MapsAutocompleteSuggestion[]>([]);
  const [category, setCategory] = useState<(typeof CARE_CATEGORIES)[number]["id"]>("clinic");
  const [customQuery, setCustomQuery] = useState("");
  const [searchCenter, setSearchCenter] = useState<{ lat: number; lng: number }>(DEFAULT_CENTER);
  const [facilities, setFacilities] = useState<SelectedFacility[]>([]);
  const [selected, setSelected] = useState<SelectedFacility | null>(null);
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [searching, setSearching] = useState(false);
  const [routing, setRouting] = useState(false);
  const [mapNotice, setMapNotice] = useState("");

  const sessionTokenRef = useRef<unknown>(null);
  const lastAutocompleteKeyRef = useRef<string | null>(null);
  const polylinesRef = useRef<MapsPolyline[]>([]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  useEffect(() => {
    const trimmed = areaInput.trim();
    if (!placesLib || trimmed.length < 2) {
      lastAutocompleteKeyRef.current = null;
      setSuggestions([]);
      return;
    }

    if (lastAutocompleteKeyRef.current === trimmed) return;
    let cancelled = false;
    let settled = false;

    const timer = window.setTimeout(() => {
      if (cancelled) return;
      lastAutocompleteKeyRef.current = trimmed;
      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib as unknown as {
        AutocompleteSessionToken: new () => unknown;
        AutocompleteSuggestion: {
          fetchAutocompleteSuggestions: (req: {
            input: string;
            sessionToken: unknown;
          }) => Promise<{ suggestions?: MapsAutocompleteSuggestion[] }>;
        };
      };
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }
      AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: trimmed,
        sessionToken: sessionTokenRef.current,
      })
        .then((res) => {
          if (cancelled) return;
          settled = true;
          setSuggestions(res.suggestions ?? []);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          settled = true;
          setSuggestions([]);
          dispatchGmpQuotaIfApplicable(err);
        });
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (!settled && lastAutocompleteKeyRef.current === trimmed) {
        lastAutocompleteKeyRef.current = null;
      }
    };
  }, [placesLib, areaInput]);

  const handleSelectSuggestion = useCallback(
    async (suggestion: MapsAutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;
      const place = suggestion.placePrediction.toPlace();
      try {
        await place.fetchFields({
          fields: ["location", "viewport", "displayName", "formattedAddress"],
        });
        sessionTokenRef.current = null;
        setSuggestions([]);
        setAreaInput(place.formattedAddress || place.displayName || "");
        if (place.location) {
          const nextCenter = { lat: place.location.lat(), lng: place.location.lng() };
          setSearchCenter(nextCenter);
          map?.panTo(nextCenter);
        }
        if (place.viewport) {
          (map as unknown as { fitBounds?: (v: unknown) => void })?.fitBounds?.(place.viewport);
        } else {
          map?.setZoom(13);
        }
      } catch (err: unknown) {
        dispatchGmpQuotaIfApplicable(err);
        setMapNotice("Could not load selected location coordinates.");
      }
    },
    [placesLib, map]
  );

  const runFacilitySearch = useCallback(
    async (overrideCategory?: (typeof CARE_CATEGORIES)[number]["id"]) => {
      if (!placesLib) return;
      const activeCategory = overrideCategory ?? category;
      const baseTerm =
        customQuery.trim() ||
        CARE_CATEGORIES.find((c) => c.id === activeCategory)?.query ||
        "medical clinic";

      setSearching(true);
      setMapNotice("");
      setSelected(null);

      try {
        const currentCenter = map?.getCenter();
        const biasCenter = currentCenter
          ? { lat: currentCenter.lat(), lng: currentCenter.lng() }
          : searchCenter;

        const { Place } = placesLib as unknown as {
          Place: {
            searchByText: (req: {
              textQuery: string;
              fields: string[];
              locationBias: { center: { lat: number; lng: number }; radius: number };
              maxResultCount: number;
            }) => Promise<{ places?: MapsPlaceDetails[] }>;
          };
        };

        const { places } = await Place.searchByText({
          textQuery: baseTerm,
          fields: [
            "id",
            "displayName",
            "formattedAddress",
            "location",
            "nationalPhoneNumber",
            "rating",
          ],
          locationBias: { center: biasCenter, radius: 12000 },
          maxResultCount: 8,
        });

        const parsed: SelectedFacility[] = (places ?? [])
          .filter((p) => Boolean(p.location))
          .map((p, index) => ({
            id: p.id || `facility-${index}`,
            name: p.displayName || "Healthcare Facility",
            address: p.formattedAddress || "Address unavailable",
            location: { lat: p.location!.lat(), lng: p.location!.lng() },
            phone: p.nationalPhoneNumber || undefined,
            rating: typeof p.rating === "number" ? p.rating : undefined,
          }));

        setFacilities(parsed);
        const googleMapsNs = (
          window as unknown as {
            google?: {
              maps?: {
                LatLngBounds?: new () => { extend: (pt: { lat: number; lng: number }) => void };
              };
            };
          }
        ).google?.maps;
        if (parsed.length === 0) {
          setMapNotice("No public facilities matched in this map area.");
        } else if (map && googleMapsNs?.LatLngBounds) {
          const bounds = new googleMapsNs.LatLngBounds();
          parsed.forEach((f) => bounds.extend(f.location));
          (map as unknown as { fitBounds?: (b: unknown) => void }).fitBounds?.(bounds);
        }
      } catch (err: unknown) {
        dispatchGmpQuotaIfApplicable(err);
        setMapNotice("Unable to search care network facilities right now.");
      } finally {
        setSearching(false);
      }
    },
    [placesLib, category, customQuery, map, searchCenter]
  );

  const handleComputeRoute = useCallback(
    async (facility: SelectedFacility) => {
      if (!routesLib || !map) return;
      setRouting(true);
      setMapNotice("");
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];

      try {
        const { Route } = routesLib as unknown as {
          Route: {
            computeRoutes: (req: {
              origin: { lat: number; lng: number };
              destination: { lat: number; lng: number };
              travelMode: string;
              fields: string[];
            }) => Promise<{
              routes?: Array<{
                distanceMeters?: number;
                durationMillis?: number;
                viewport?: unknown;
                createPolylines: () => MapsPolyline[];
              }>;
            }>;
          };
        };

        const { routes } = await Route.computeRoutes({
          origin: searchCenter,
          destination: facility.location,
          travelMode: "DRIVING",
          fields: ["path", "distanceMeters", "durationMillis", "viewport"],
        });

        const primaryRoute = routes?.[0];
        if (!primaryRoute) {
          setRouteSummary(null);
          setMapNotice("No driving route available to this facility.");
          return;
        }

        const newPolylines = primaryRoute.createPolylines();
        newPolylines.forEach((polyline) => {
          polyline.setOptions({ strokeColor: "#5ac7ff", strokeWeight: 5 });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (primaryRoute.viewport) {
          (map as unknown as { fitBounds?: (b: unknown) => void }).fitBounds?.(primaryRoute.viewport);
        }

        setRouteSummary({
          facilityName: facility.name,
          distanceKm: ((primaryRoute.distanceMeters ?? 0) / 1000).toFixed(1),
          durationMins: Math.max(1, Math.round((primaryRoute.durationMillis ?? 0) / 60000)),
        });
      } catch (err: unknown) {
        dispatchGmpQuotaIfApplicable(err);
        setMapNotice("Unable to calculate travel time to the selected facility.");
      } finally {
        setRouting(false);
      }
    },
    [routesLib, map, searchCenter]
  );

  function submitSearch(event: FormEvent) {
    event.preventDefault();
    void runFacilitySearch();
  }

  return (
    <div className="map-panel-body">
      <div className="map-controls-grid">
        <div className="autocomplete-wrap">
          <label className="field-label" htmlFor="map-area-autocomplete">
            Search city or neighborhood
          </label>
          <input
            id="map-area-autocomplete"
            placeholder="Enter city, ZIP, or district…"
            value={areaInput}
            onChange={(e) => setAreaInput(e.target.value)}
          />
          {suggestions.length > 0 && (
            <ul className="autocomplete-dropdown" role="listbox">
              {suggestions.map((s) => {
                const pred = s.placePrediction;
                if (!pred) return null;
                return (
                  <li key={pred.placeId || pred.text.text}>
                    <button
                      type="button"
                      onClick={() => void handleSelectSuggestion(s)}
                    >
                      <MapPin size={13} />
                      <span>{pred.text.text}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <form className="facility-search-form" onSubmit={submitSearch}>
          <label className="field-label" htmlFor="facility-query-input">
            Public facility keyword (optional)
          </label>
          <div className="inline-form">
            <input
              id="facility-query-input"
              placeholder="e.g., community health clinic, pharmacy"
              value={customQuery}
              onChange={(e) => setCustomQuery(e.target.value)}
            />
            <button type="submit" className="primary-button" disabled={searching || !placesLib}>
              <Search size={14} />
              {searching ? "Searching…" : "Find facilities"}
            </button>
          </div>
        </form>
      </div>

      <div className="chip-row">
        {CARE_CATEGORIES.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`filter-chip ${category === item.id ? "active" : ""}`}
            onClick={() => {
              setCategory(item.id);
              setCustomQuery("");
              void runFacilitySearch(item.id);
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      {mapNotice && <p className="muted map-notice">{mapNotice}</p>}

      <div className="map-layout-split">
        <div className="map-canvas-frame">
          <GoogleMap
            mapId="DEMO_MAP_ID"
            internalUsageAttributionIds={["gmp_mcp_codeassist_v1_aistudio"]}
            defaultCenter={DEFAULT_CENTER}
            defaultZoom={12}
            gestureHandling="greedy"
            style={{ width: "100%", height: "420px" }}
            onClick={() => setSelected(null)}
          >
            <AdvancedMarker position={searchCenter} title="Reference center">
              <Pin background="#0ea5e9" borderColor="#e0f2fe" glyphColor="#ffffff" />
            </AdvancedMarker>

            {facilities.map((facility) => (
              <AdvancedMarker
                key={facility.id}
                position={facility.location}
                title={facility.name}
                onClick={() => setSelected(facility)}
              >
                <Pin background="#10b981" borderColor="#d1fae5" glyphColor="#052e16" />
              </AdvancedMarker>
            ))}

            {selected && (
              <InfoWindow position={selected.location} onCloseClick={() => setSelected(null)}>
                <div className="map-infowindow">
                  <strong>{selected.name}</strong>
                  <p>{selected.address}</p>
                  {selected.phone && <p>{selected.phone}</p>}
                  <div className="map-infowindow-actions">
                    <button
                      type="button"
                      onClick={() => void handleComputeRoute(selected)}
                      disabled={routing}
                    >
                      {routing ? "Routing…" : "Estimate travel route"}
                    </button>
                    <button type="button" onClick={() => onAttachFacility(selected)}>
                      Attach
                    </button>
                    {onScheduleFacility && (
                      <button type="button" onClick={() => onScheduleFacility(selected)}>
                        Schedule
                      </button>
                    )}
                  </div>
                </div>
              </InfoWindow>
            )}
          </GoogleMap>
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
              <small>Non-emergency reference travel estimate from map origin.</small>
            </div>
          )}

          {facilities.length === 0 ? (
            <div className="empty-state-box">
              <Building2 size={18} />
              <p>Select a category or search a city to discover public clinics, hospitals, or pharmacies.</p>
            </div>
          ) : (
            <ul className="facility-results">
              {facilities.map((facility) => (
                <li
                  key={facility.id}
                  className={`facility-card ${selected?.id === facility.id ? "selected" : ""}`}
                >
                  <div className="facility-card-main">
                    <b>{facility.name}</b>
                    <small>{facility.address}</small>
                    {facility.phone && <small>{facility.phone}</small>}
                  </div>
                  <div className="facility-card-actions">
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => {
                        setSelected(facility);
                        map?.panTo(facility.location);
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
                      onClick={() => onAttachFacility(facility)}
                    >
                      Attach
                    </button>
                    {onScheduleFacility && (
                      <button
                        type="button"
                        className="primary-button"
                        onClick={() => onScheduleFacility(facility)}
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
  );
}

export function CareNetworkMapPanel({
  mapsApiKey,
  onAttachFacility,
  onScheduleFacility,
}: {
  mapsApiKey: string;
  onAttachFacility: (facility: SelectedFacility) => void;
  onScheduleFacility?: (facility: SelectedFacility) => void;
}) {
  if (!mapsApiKey) {
    return (
      <article className="panel full-span-panel" id="care-map">
        <div className="panel-heading">
          <div className="icon-tile green">
            <MapPin size={18} />
          </div>
          <div>
            <h3>Care network facility map</h3>
            <p>Discover public clinics, hospitals, pharmacies, and non-emergency travel estimates.</p>
          </div>
        </div>
        <div className="empty-state-box">
          <MapPin size={18} />
          <p>Google Maps API key is not configured for this environment yet.</p>
        </div>
      </article>
    );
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
            Public facility directory and non-emergency travel estimates. Patient identifiers are never sent to map services.
          </p>
        </div>
      </div>
      <APIProvider apiKey={mapsApiKey}>
        <CareNetworkMapInner
          onAttachFacility={onAttachFacility}
          onScheduleFacility={onScheduleFacility}
        />
      </APIProvider>
    </article>
  );
}
