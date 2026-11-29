"use client";

import { useEffect, useRef, useState } from "react";
import { requestJson, type ApiResult } from "@/lib/client/api";
import { geocodeResponseSchema } from "@/lib/client/responseSchemas";
import { INPUT_LIMITS, TIMING } from "@/lib/constants";
import type { GeocodeLocation } from "@/lib/domain/types";

/** State and actions exposed by {@link useCitySearch}. */
export interface CitySearchState {
  readonly query: string;
  readonly setQuery: (query: string) => void;
  readonly results: readonly GeocodeLocation[];
  readonly isSearching: boolean;
  readonly message: string | null;
  /** Clears the query, results and message (e.g. after a city or preset is chosen). */
  readonly reset: () => void;
}

/**
 * Screen-reader status text for a finished search.
 * @param result Geocode API result.
 * @param query The trimmed query that was searched.
 */
export function searchMessageFor(
  result: ApiResult<{ results: GeocodeLocation[] }>,
  query: string,
): string {
  if (!result.ok) return result.error;
  const count = result.data.results.length;
  if (count === 0) return `No Indian city matched “${query}”. Try a nearby larger town.`;
  return `${count} matching ${count === 1 ? "place" : "places"} found.`;
}

/**
 * Debounced, abortable Indian city search against `/api/geocode`.
 */
export function useCitySearch(): CitySearchState {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<readonly GeocodeLocation[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < INPUT_LIMITS.CITY_QUERY_MIN_CHARS) {
      setResults([]);
      setIsSearching(false);
      setMessage(null);
      return undefined;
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
      setResults(result.ok ? result.data.results : []);
      setMessage(searchMessageFor(result, trimmed));
      setIsSearching(false);
    }, TIMING.SEARCH_DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
      abortRef.current?.abort();
    };
  }, [query]);

  const reset = (): void => {
    setQuery("");
    setResults([]);
    setMessage(null);
  };

  return { query, setQuery, results, isSearching, message, reset };
}
