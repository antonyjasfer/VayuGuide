import { NextResponse } from "next/server";
import { z } from "zod";
import { TTLCache } from "@/lib/cache/ttlCache";
import type { AqiSnapshot, HourlyAqiPoint, PollutantReadings } from "@/lib/domain/types";
import { computeCpcbNaqi } from "@/lib/domain/naqi";
import { formatIstTimestamp, getIstHourInfo } from "@/lib/domain/time";
import { analyzeHourlyWindows } from "@/lib/domain/windows";
import {
  assertSafeUpstreamUrl,
  sanitizeErrorMessage,
  sanitizeUserText,
} from "@/lib/security/sanitize";

const aqiQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
  city: z.string().trim().max(100).optional(),
  state: z.string().trim().max(100).optional(),
});

const openMeteoAqiSchema = z.object({
  current: z.object({
    time: z.string(),
    pm2_5: z.number().nullable().optional(),
    pm10: z.number().nullable().optional(),
    nitrogen_dioxide: z.number().nullable().optional(),
    sulphur_dioxide: z.number().nullable().optional(),
    carbon_monoxide: z.number().nullable().optional(),
    ozone: z.number().nullable().optional(),
    us_aqi: z.number().nullable().optional(),
    european_aqi: z.number().nullable().optional(),
  }),
  hourly: z.object({
    time: z.array(z.string()),
    pm2_5: z.array(z.number().nullable()).optional(),
    pm10: z.array(z.number().nullable()).optional(),
    nitrogen_dioxide: z.array(z.number().nullable()).optional(),
    sulphur_dioxide: z.array(z.number().nullable()).optional(),
    carbon_monoxide: z.array(z.number().nullable()).optional(),
    ozone: z.array(z.number().nullable()).optional(),
  }),
});

// 10-minute TTL cache keyed by rounded coordinates (lat, lon)
const aqiCache = new TTLCache<AqiSnapshot>(250, 10 * 60 * 1000);

/**
 * Exposes cache clearing for automated tests.
 */
export function clearAqiCache(): void {
  aqiCache.clear();
}

function buildHourlyForecastPoints(
  data: z.infer<typeof openMeteoAqiSchema>,
  currentTimeIso: string,
): HourlyAqiPoint[] {
  const times = data.hourly.time;
  let startIndex = times.findIndex((t) => t >= currentTimeIso.slice(0, 13));
  if (startIndex < 0) {
    startIndex = 0;
  }

  const endIndex = Math.min(times.length, startIndex + 24);
  const points: HourlyAqiPoint[] = [];

  for (let i = startIndex; i < endIndex; i += 1) {
    const timeIso = times[i];
    if (!timeIso) {
      continue;
    }
    const readings: PollutantReadings = {
      pm2_5: data.hourly.pm2_5?.[i] ?? null,
      pm10: data.hourly.pm10?.[i] ?? null,
      nitrogen_dioxide: data.hourly.nitrogen_dioxide?.[i] ?? null,
      sulphur_dioxide: data.hourly.sulphur_dioxide?.[i] ?? null,
      carbon_monoxide: data.hourly.carbon_monoxide?.[i] ?? null,
      ozone: data.hourly.ozone?.[i] ?? null,
    };

    const computed = computeCpcbNaqi(readings);
    // Open-Meteo returns local timestamps when timezone=Asia/Kolkata (e.g., "2026-11-27T14:00")
    const istIso = timeIso.endsWith("Z") || timeIso.includes("+") ? timeIso : `${timeIso}:00+05:30`;
    const { hourIst, hourLabelIst } = getIstHourInfo(istIso);

    points.push({
      timeIso,
      hourIst,
      hourLabelIst,
      pm2_5: Number((readings.pm2_5 ?? 0).toFixed(1)),
      pm10: Number((readings.pm10 ?? 0).toFixed(1)),
      cpcbAqi: computed.cpcbAqi,
      category: computed.category,
    });
  }

  return points;
}

function optionalText(value: string | null): string | undefined {
  return value ? sanitizeUserText(value, 100) : undefined;
}

/**
 * Fetches live air quality telemetry from Open-Meteo and computes Indian CPCB NAQI + 24h windows.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const { searchParams } = new URL(request.url);
  const parsed = aqiQuerySchema.safeParse({
    lat: searchParams.get("lat"),
    lon: searchParams.get("lon"),
    city: optionalText(searchParams.get("city")),
    state: optionalText(searchParams.get("state")),
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid coordinates. Provide latitude (-90..90) and longitude (-180..180)." },
      { status: 400 },
    );
  }

  const { lat, lon, city, state } = parsed.data;
  const cacheKey = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  const cached = aqiCache.get(cacheKey);

  if (cached.hit && cached.value) {
    const responsePayload: AqiSnapshot = {
      ...cached.value,
      location: {
        name: city ?? cached.value.location.name,
        state: state ?? cached.value.location.state,
        latitude: Number(lat.toFixed(4)),
        longitude: Number(lon.toFixed(4)),
      },
    };
    return NextResponse.json(responsePayload, {
      status: 200,
      headers: { "X-Cache": "HIT" },
    });
  }

  try {
    const upstreamUrl = new URL("https://air-quality-api.open-meteo.com/v1/air-quality");
    upstreamUrl.searchParams.set("latitude", lat.toFixed(4));
    upstreamUrl.searchParams.set("longitude", lon.toFixed(4));
    upstreamUrl.searchParams.set(
      "current",
      "pm2_5,pm10,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide,ozone,us_aqi,european_aqi",
    );
    upstreamUrl.searchParams.set(
      "hourly",
      "pm2_5,pm10,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide,ozone",
    );
    upstreamUrl.searchParams.set("timezone", "Asia/Kolkata");
    upstreamUrl.searchParams.set("forecast_days", "2");

    assertSafeUpstreamUrl(upstreamUrl);

    const response = await fetch(upstreamUrl.toString(), {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });

    if (!response.ok) {
      return NextResponse.json(
        { error: "Live AQI service is temporarily unavailable." },
        { status: 502 },
      );
    }

    const rawJson: unknown = await response.json();
    const validated = openMeteoAqiSchema.safeParse(rawJson);
    if (!validated.success) {
      return NextResponse.json(
        { error: "Unexpected air quality data format from upstream provider." },
        { status: 502 },
      );
    }

    const readings: PollutantReadings = {
      pm2_5: validated.data.current.pm2_5 ?? null,
      pm10: validated.data.current.pm10 ?? null,
      nitrogen_dioxide: validated.data.current.nitrogen_dioxide ?? null,
      sulphur_dioxide: validated.data.current.sulphur_dioxide ?? null,
      carbon_monoxide: validated.data.current.carbon_monoxide ?? null,
      ozone: validated.data.current.ozone ?? null,
      us_aqi: validated.data.current.us_aqi ?? null,
      european_aqi: validated.data.current.european_aqi ?? null,
    };

    const cpcb = computeCpcbNaqi(readings);
    const hourly = buildHourlyForecastPoints(validated.data, validated.data.current.time);
    const windows = analyzeHourlyWindows(hourly);
    const now = new Date();

    const snapshot: AqiSnapshot = {
      location: {
        name: city ?? `Coordinates (${lat.toFixed(2)}, ${lon.toFixed(2)})`,
        state: state ?? "India",
        latitude: Number(lat.toFixed(4)),
        longitude: Number(lon.toFixed(4)),
      },
      cpcbAqi: cpcb.cpcbAqi,
      category: cpcb.category,
      dominantPollutant: cpcb.dominantPollutant,
      dominantPollutantId: cpcb.dominantPollutantId,
      subIndices: cpcb.subIndices,
      readings,
      hourly,
      windows,
      source: "Open-Meteo Air Quality + CPCB NAQI Formula",
      fetchedAtIso: now.toISOString(),
      fetchedAtIst: formatIstTimestamp(now),
    };

    aqiCache.set(cacheKey, snapshot);

    return NextResponse.json(snapshot, {
      status: 200,
      headers: { "X-Cache": "MISS" },
    });
  } catch {
    return NextResponse.json(
      { error: sanitizeErrorMessage("Unable to fetch live AQI telemetry right now.") },
      { status: 502 },
    );
  }
}
