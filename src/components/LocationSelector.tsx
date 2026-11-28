"use client";

import { requestJson } from "@/lib/client/api";
import { geocodeResponseSchema } from "@/lib/client/responseSchemas";
import { useEffect, useId, useRef, useState } from "react";
import { LocateFixed, MapPin, Search, Sparkles } from "lucide-react";
import type { EvaluatorPreset, GeocodeLocation } from "@/lib/domain/types";
import { EVALUATOR_PRESETS } from "@/lib/presets";
import { INPUT_LIMITS } from "@/lib/constants";

const SEARCH_DEBOUNCE_MS = 300;

interface LocationSelectorProps {
  activeLocation: GeocodeLocation;
  activePresetId: string | null;
  isLoadingAqi: boolean;
  onSelectLocation: (location: GeocodeLocation) => void;
  onSelectPreset: (preset: EvaluatorPreset) => void;
}

/**
 * Location search (debounced 300ms with AbortController), GPS geolocation, and 1-click evaluator presets.
 */
export function LocationSelector({
  activeLocation,
  activePresetId,
  isLoadingAqi,
  onSelectLocation,
  onSelectPreset,
}: LocationSelectorProps) {
  const searchInputId = useId();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GeocodeLocation[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [geoStatus, setGeoStatus] = useState<string | null>(null);
  const [searchMessage, setSearchMessage] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < INPUT_LIMITS.CITY_QUERY_MIN_CHARS) {
      setResults([]);
      setIsSearching(false);
      setSearchMessage(null);
      return;
    }

    const timer = window.setTimeout(async () => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setIsSearching(true);

      const result = await requestJson(
        `/api/geocode?q=${encodeURIComponent(trimmed)}`,
        geocodeResponseSchema,
        { fallbackError: "City search is unavailable right now.", signal: controller.signal },
      );
      if (controller.signal.aborted) return;
      const found = result.ok ? result.data.results : [];
      setResults(found);
      setSearchMessage(
        result.ok
          ? found.length === 0
            ? `No Indian city matched “${trimmed}”. Try a nearby larger town.`
            : `${found.length} matching ${found.length === 1 ? "place" : "places"} found.`
          : result.error,
      );
      setIsSearching(false);
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timer);
      abortRef.current?.abort();
    };
  }, [query]);

  const handleUseMyLocation = () => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setGeoStatus("Browser geolocation is unavailable in this environment.");
      return;
    }

    setGeoStatus("Requesting GPS coordinates...");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setGeoStatus(null);
        onSelectLocation({
          id: Date.now(),
          name: "Current Location",
          state: "India",
          country: "India",
          latitude: Number(position.coords.latitude.toFixed(4)),
          longitude: Number(position.coords.longitude.toFixed(4)),
          displayName: `My Location (${position.coords.latitude.toFixed(2)}, ${position.coords.longitude.toFixed(2)})`,
        });
      },
      () => {
        setGeoStatus("Location access denied or unavailable. Please search any Indian city below.");
      },
      { timeout: 8000, maximumAge: 300_000 },
    );
  };

  return (
    <section
      aria-labelledby="presets-heading"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="presets-heading" className="text-base font-semibold text-slate-900">
            1-Click Evaluator Scenarios &amp; Indian City Search
          </h2>
          <p className="mt-0.5 text-sm text-slate-700">
            Test live winter smog telemetry across Indian cities or search any town across India.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-800">
          <MapPin className="h-3.5 w-3.5 text-slate-700" aria-hidden="true" />
          Active: {activeLocation.displayName}
        </span>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
        {EVALUATOR_PRESETS.map((preset) => {
          const isSelected = activePresetId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setQuery("");
                setResults([]);
                onSelectPreset(preset);
              }}
              aria-pressed={isSelected}
              className={`flex flex-col items-start rounded-lg border px-3.5 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 ${
                isSelected
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200 bg-slate-50 text-slate-900 hover:border-slate-300 hover:bg-slate-100"
              }`}
            >
              <span className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wide opacity-90">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                {preset.shortTag}
              </span>
              <span className="mt-1 text-sm font-medium leading-snug">{preset.label}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="relative flex-1">
          <label htmlFor={searchInputId} className="block text-sm font-medium text-slate-800">
            Search any Indian city or town
          </label>
          <div className="relative mt-1.5">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-600"
              aria-hidden="true"
            />
            <input
              id={searchInputId}
              ref={searchInputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g., Lucknow, Patna, Pune, Ahmedabad, Jaipur..."
              autoComplete="off"
              className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-500 focus-visible:border-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
            />
          </div>

          <p role="status" className="mt-1 min-h-4 text-xs text-slate-700">
            {isSearching ? "Searching Indian cities…" : (searchMessage ?? "")}
          </p>

          {results.length > 0 && (
            <div
              role="region"
              aria-label="City search suggestions"
              className="mt-1.5 rounded-lg border border-slate-200 bg-white shadow-md"
            >
              <ul className="divide-y divide-slate-100">
                {results.map((loc) => (
                  <li key={loc.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setQuery("");
                        setResults([]);
                        setSearchMessage(`Selected ${loc.displayName}.`);
                        onSelectLocation(loc);
                        // The chosen button unmounts; keep keyboard users in a sensible place.
                        searchInputRef.current?.focus();
                      }}
                      className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-sm text-slate-900 hover:bg-slate-50 focus-visible:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-900"
                    >
                      <span className="font-medium">{loc.displayName}</span>
                      <span className="text-xs text-slate-600">
                        {loc.latitude.toFixed(2)}°N, {loc.longitude.toFixed(2)}°E
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleUseMyLocation}
          disabled={isLoadingAqi}
          className="inline-flex h-[42px] shrink-0 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-900 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <LocateFixed className="h-4 w-4 text-slate-700" aria-hidden="true" />
          Use GPS Location
        </button>
      </div>

      {geoStatus ? (
        <p role="status" aria-live="polite" className="mt-2 text-xs font-medium text-slate-700">
          {geoStatus}
        </p>
      ) : null}
    </section>
  );
}
