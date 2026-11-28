import { FORECAST } from "@/lib/constants";
import type { AqiSnapshot, TimeWindow } from "@/lib/domain/types";
import type { AqiContextInput } from "@/lib/schemas";

const ONE_DECIMAL = 1;

function label(window: TimeWindow): string {
  return `${window.startLabel}–${window.endLabel}`;
}

/**
 * Converts a live snapshot into the compact, schema-validated context the advisory and chat
 * APIs accept (labels, rounded readings, and the next-hours AQI range for the trend rule).
 * @param aqi Live snapshot from /api/aqi.
 */
export function toAqiContext(aqi: AqiSnapshot): AqiContextInput {
  const lookahead = aqi.hourly
    .slice(0, FORECAST.TREND_LOOKAHEAD_HOURS)
    .filter((p) => p.dataAvailable !== false)
    .map((p) => p.cpcbAqi);
  const range = lookahead.length > 0 ? lookahead : [aqi.cpcbAqi];
  const no2 = aqi.readings.nitrogen_dioxide;
  return {
    city: aqi.location.name,
    state: aqi.location.state,
    latitude: aqi.location.latitude,
    longitude: aqi.location.longitude,
    cpcbAqi: aqi.cpcbAqi,
    category: aqi.category,
    dominantPollutant: aqi.dominantPollutant,
    pm25: Number((aqi.readings.pm2_5 ?? 0).toFixed(ONE_DECIMAL)),
    pm10: Number((aqi.readings.pm10 ?? 0).toFixed(ONE_DECIMAL)),
    ...(no2 !== null && no2 !== undefined ? { no2: Number(no2.toFixed(ONE_DECIMAL)) } : {}),
    safestOutdoorWindow: label(aqi.windows.safestOutdoorWindow),
    safeVentilationWindow: label(aqi.windows.safeVentilationWindow),
    peakSmogWindow: label(aqi.windows.peakSmogWindow),
    crossVentilationAdvised: aqi.windows.crossVentilationAdvised,
    fetchedAtIst: aqi.fetchedAtIst,
    nextHoursMaxAqi: Math.max(...range),
    nextHoursMinAqi: Math.min(...range),
  };
}
