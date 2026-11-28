"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { requestJson } from "@/lib/client/api";
import { aqiSnapshotSchema } from "@/lib/client/responseSchemas";
import type { AqiSnapshot, GeocodeLocation } from "@/lib/domain/types";

/** State exposed by {@link useLiveAqi}. */
export interface LiveAqiState {
  readonly aqi: AqiSnapshot | null;
  readonly isLoading: boolean;
  readonly error: string | null;
  readonly refresh: () => void;
}

/**
 * Loads the live CPCB snapshot for a location, cancelling superseded requests and keeping
 * the previous snapshot visible while a refresh is in flight.
 * @param location Selected city or GPS point.
 */
export function useLiveAqi(location: GeocodeLocation): LiveAqiState {
  const [aqi, setAqi] = useState<AqiSnapshot | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const controllerRef = useRef<AbortController | null>(null);

  const load = useCallback(async (target: GeocodeLocation) => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setIsLoading(true);
    setError(null);
    const params = new URLSearchParams({
      lat: String(target.latitude),
      lon: String(target.longitude),
      city: target.name,
      state: target.state,
    });
    const result = await requestJson(`/api/aqi?${params.toString()}`, aqiSnapshotSchema, {
      fallbackError: "Unable to reach the live AQI service. Please retry.",
      signal: controller.signal,
    });
    if (controller.signal.aborted) return;
    if (result.ok) {
      setAqi(result.data);
    } else if (!result.aborted) {
      setError(result.error);
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    void load(location);
    return () => controllerRef.current?.abort();
  }, [location, load]);

  const refresh = useCallback(() => void load(location), [load, location]);
  return { aqi, isLoading, error, refresh };
}
