"use client";

import { useState } from "react";
import { TIMING } from "@/lib/constants";
import type { GeocodeLocation } from "@/lib/domain/types";

const COORD_DECIMALS = 4;
const LABEL_DECIMALS = 2;

/**
 * Converts a browser position into the location shape the workspace uses.
 * @param coords Browser geolocation coordinates.
 */
export function locationFromCoords(coords: {
  latitude: number;
  longitude: number;
}): GeocodeLocation {
  return {
    id: Date.now(),
    name: "Current Location",
    state: "India",
    country: "India",
    latitude: Number(coords.latitude.toFixed(COORD_DECIMALS)),
    longitude: Number(coords.longitude.toFixed(COORD_DECIMALS)),
    displayName: `My Location (${coords.latitude.toFixed(LABEL_DECIMALS)}, ${coords.longitude.toFixed(LABEL_DECIMALS)})`,
  };
}

/**
 * Browser GPS lookup with a status message for screen readers.
 * @param onLocate Called with the resolved location.
 */
export function useGeolocation(onLocate: (location: GeocodeLocation) => void): {
  status: string | null;
  locate: () => void;
} {
  const [status, setStatus] = useState<string | null>(null);

  const locate = (): void => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setStatus("Browser geolocation is unavailable in this environment.");
      return;
    }
    setStatus("Requesting GPS coordinates...");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setStatus(null);
        onLocate(locationFromCoords(position.coords));
      },
      () =>
        setStatus("Location access denied or unavailable. Please search any Indian city below."),
      { timeout: TIMING.GPS_TIMEOUT_MS, maximumAge: TIMING.GPS_MAX_AGE_MS },
    );
  };

  return { status, locate };
}
