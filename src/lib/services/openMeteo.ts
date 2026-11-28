import { z } from "zod";
import { CACHE, FORECAST, IST_OFFSET_SUFFIX, IST_TIME_ZONE } from "@/lib/constants";
import { TTLCache } from "@/lib/cache/ttlCache";
import { computeCpcbNaqi } from "@/lib/domain/naqi";
import { formatIstTimestamp, getIstHourInfo } from "@/lib/domain/time";
import { analyzeHourlyWindows } from "@/lib/domain/windows";
import type {
  AqiSnapshot,
  GeocodeLocation,
  HourlyAqiPoint,
  PollutantReadings,
} from "@/lib/domain/types";
import { dedupeInFlight, fetchJson } from "./http";

const AQI_ENDPOINT = "https://air-quality-api.open-meteo.com/v1/air-quality";
const GEOCODE_ENDPOINT = "https://geocoding-api.open-meteo.com/v1/search";
const POLLUTANT_FIELDS = "pm2_5,pm10,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide,ozone";
const GEOCODE_RESULT_COUNT = "8";
const FORECAST_DAYS = "2";
const COORD_DISPLAY_DECIMALS = 4;
const ISO_HOUR_PREFIX_LENGTH = 13;

const nullableNumber = z.number().nullable().optional();
const hourlySeries = z.array(z.number().nullable()).optional();

const openMeteoAqiSchema = z.object({
  current: z.object({
    time: z.string(),
    pm2_5: nullableNumber,
    pm10: nullableNumber,
    nitrogen_dioxide: nullableNumber,
    sulphur_dioxide: nullableNumber,
    carbon_monoxide: nullableNumber,
    ozone: nullableNumber,
    us_aqi: nullableNumber,
    european_aqi: nullableNumber,
  }),
  hourly: z.object({
    time: z.array(z.string()),
    pm2_5: hourlySeries,
    pm10: hourlySeries,
    nitrogen_dioxide: hourlySeries,
    sulphur_dioxide: hourlySeries,
    carbon_monoxide: hourlySeries,
    ozone: hourlySeries,
  }),
});

const openMeteoGeocodeSchema = z.object({
  results: z
    .array(
      z.object({
        id: z.number(),
        name: z.string(),
        latitude: z.number(),
        longitude: z.number(),
        country: z.string().optional(),
        country_code: z.string().optional(),
        admin1: z.string().optional(),
      }),
    )
    .optional(),
});

type OpenMeteoAqi = z.infer<typeof openMeteoAqiSchema>;

const aqiCache = new TTLCache<AqiSnapshot>(CACHE.AQI_MAX_ENTRIES, CACHE.AQI_TTL_MS);
const geocodeCache = new TTLCache<GeocodeLocation[]>(
  CACHE.GEOCODE_MAX_ENTRIES,
  CACHE.GEOCODE_TTL_MS,
);

/** Clears both Open-Meteo caches (used by tests). */
export function clearOpenMeteoCaches(): void {
  aqiCache.clear();
  geocodeCache.clear();
}

/** Coordinates plus optional display names for an AQI lookup. */
export interface AqiQuery {
  readonly lat: number;
  readonly lon: number;
  readonly city?: string | undefined;
  readonly state?: string | undefined;
}

function readingsAt(series: OpenMeteoAqi["hourly"], index: number): PollutantReadings {
  return {
    pm2_5: series.pm2_5?.[index] ?? null,
    pm10: series.pm10?.[index] ?? null,
    nitrogen_dioxide: series.nitrogen_dioxide?.[index] ?? null,
    sulphur_dioxide: series.sulphur_dioxide?.[index] ?? null,
    carbon_monoxide: series.carbon_monoxide?.[index] ?? null,
    ozone: series.ozone?.[index] ?? null,
  };
}

function toIstIso(localTime: string): string {
  return localTime.endsWith("Z") || localTime.includes("+")
    ? localTime
    : `${localTime}${IST_OFFSET_SUFFIX}`;
}

function buildHourlyForecast(data: OpenMeteoAqi): HourlyAqiPoint[] {
  const times = data.hourly.time;
  const currentHour = data.current.time.slice(0, ISO_HOUR_PREFIX_LENGTH);
  const start = Math.max(
    0,
    times.findIndex((t) => t >= currentHour),
  );
  return times.slice(start, start + FORECAST.HOURS).map((timeIso, offset) => {
    const readings = readingsAt(data.hourly, start + offset);
    const naqi = computeCpcbNaqi(readings);
    return {
      timeIso,
      ...getIstHourInfo(toIstIso(timeIso)),
      pm2_5: Number((readings.pm2_5 ?? 0).toFixed(1)),
      pm10: Number((readings.pm10 ?? 0).toFixed(1)),
      cpcbAqi: naqi.cpcbAqi,
      category: naqi.category,
      dataAvailable: naqi.dataAvailable,
    };
  });
}

function toSnapshot(data: OpenMeteoAqi, query: AqiQuery, now: Date): AqiSnapshot {
  const { current } = data;
  const readings: PollutantReadings = {
    pm2_5: current.pm2_5 ?? null,
    pm10: current.pm10 ?? null,
    nitrogen_dioxide: current.nitrogen_dioxide ?? null,
    sulphur_dioxide: current.sulphur_dioxide ?? null,
    carbon_monoxide: current.carbon_monoxide ?? null,
    ozone: current.ozone ?? null,
    us_aqi: current.us_aqi ?? null,
    european_aqi: current.european_aqi ?? null,
  };
  const naqi = computeCpcbNaqi(readings);
  const hourly = buildHourlyForecast(data);
  return {
    location: locationFor(query),
    ...naqi,
    readings,
    hourly,
    windows: analyzeHourlyWindows(hourly),
    source: "Open-Meteo Air Quality + CPCB NAQI Formula",
    fetchedAtIso: now.toISOString(),
    fetchedAtIst: formatIstTimestamp(now),
  };
}

function locationFor(query: AqiQuery): AqiSnapshot["location"] {
  const keyDecimals = CACHE.COORD_KEY_DECIMALS;
  return {
    name:
      query.city ??
      `Coordinates (${query.lat.toFixed(keyDecimals)}, ${query.lon.toFixed(keyDecimals)})`,
    state: query.state ?? "India",
    latitude: Number(query.lat.toFixed(COORD_DISPLAY_DECIMALS)),
    longitude: Number(query.lon.toFixed(COORD_DISPLAY_DECIMALS)),
  };
}

/**
 * Returns a live CPCB AQI snapshot for the coordinates. Results are cached per ~1 km cell
 * for 10 minutes, and concurrent identical lookups share one upstream request.
 * @param query Coordinates and optional display names.
 * @param now Clock override for tests.
 * @throws {UpstreamError} when Open-Meteo is unreachable, slow or returns bad data.
 */
export async function getAqiSnapshot(
  query: AqiQuery,
  now: Date = new Date(),
): Promise<{ snapshot: AqiSnapshot; cacheHit: boolean }> {
  const decimals = CACHE.COORD_KEY_DECIMALS;
  const key = `${query.lat.toFixed(decimals)},${query.lon.toFixed(decimals)}`;
  const cached = aqiCache.get(key);
  if (cached.hit && cached.value) {
    return { snapshot: { ...cached.value, location: locationFor(query) }, cacheHit: true };
  }

  const snapshot = await dedupeInFlight(`aqi:${key}`, async () => {
    const url = new URL(AQI_ENDPOINT);
    url.searchParams.set("latitude", query.lat.toFixed(COORD_DISPLAY_DECIMALS));
    url.searchParams.set("longitude", query.lon.toFixed(COORD_DISPLAY_DECIMALS));
    url.searchParams.set("current", `${POLLUTANT_FIELDS},us_aqi,european_aqi`);
    url.searchParams.set("hourly", POLLUTANT_FIELDS);
    url.searchParams.set("timezone", IST_TIME_ZONE);
    url.searchParams.set("forecast_days", FORECAST_DAYS);
    const data = await fetchJson(url, openMeteoAqiSchema);
    const fresh = toSnapshot(data, query, now);
    aqiCache.set(key, fresh);
    return fresh;
  });
  return { snapshot: { ...snapshot, location: locationFor(query) }, cacheHit: false };
}

/**
 * Searches Indian cities and towns via the keyless Open-Meteo geocoder (24 h cache,
 * case-insensitive, in-flight dedupe). Non-Indian matches are dropped.
 * @param query Sanitised search text (2–80 chars).
 * @throws {UpstreamError} on upstream failure.
 */
export async function searchIndianCities(
  query: string,
): Promise<{ results: GeocodeLocation[]; cacheHit: boolean }> {
  const key = query.toLowerCase();
  const cached = geocodeCache.get(key);
  if (cached.hit && cached.value) {
    return { results: cached.value, cacheHit: true };
  }

  const results = await dedupeInFlight(`geo:${key}`, async () => {
    const url = new URL(GEOCODE_ENDPOINT);
    url.searchParams.set("name", query);
    url.searchParams.set("count", GEOCODE_RESULT_COUNT);
    url.searchParams.set("language", "en");
    url.searchParams.set("format", "json");
    url.searchParams.set("countryCode", "IN");
    const data = await fetchJson(url, openMeteoGeocodeSchema);
    const mapped: GeocodeLocation[] = (data.results ?? [])
      .filter((item) => !item.country_code || item.country_code.toUpperCase() === "IN")
      .map((item) => {
        const state = item.admin1 ?? "India";
        return {
          id: item.id,
          name: item.name,
          state,
          country: item.country ?? "India",
          latitude: Number(item.latitude.toFixed(COORD_DISPLAY_DECIMALS)),
          longitude: Number(item.longitude.toFixed(COORD_DISPLAY_DECIMALS)),
          displayName: state !== item.name ? `${item.name}, ${state}` : item.name,
        };
      });
    geocodeCache.set(key, mapped);
    return mapped;
  });
  return { results, cacheHit: false };
}
