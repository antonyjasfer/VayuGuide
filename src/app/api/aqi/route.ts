import { NextResponse } from "next/server";
import { z } from "zod";
import { INDIA_BOUNDS, INPUT_LIMITS } from "@/lib/constants";
import { enforceRateLimit, jsonError, upstreamFailure } from "@/lib/http/responses";
import { aqiRateLimiter } from "@/lib/security/rateLimit";
import { sanitizeUserText } from "@/lib/security/sanitize";
import { getAqiSnapshot } from "@/lib/services/openMeteo";

const placeName = z
  .string()
  .transform((value) => sanitizeUserText(value, INPUT_LIMITS.PLACE_NAME_MAX_CHARS))
  .pipe(z.string().min(1))
  .optional();

/** Non-empty numeric query parameter within [min, max] (blank strings never coerce to 0). */
function coordinate(min: number, max: number) {
  return z.string().trim().min(1).pipe(z.coerce.number<string>().min(min).max(max));
}

const aqiQuerySchema = z.object({
  lat: coordinate(INDIA_BOUNDS.LAT_MIN, INDIA_BOUNDS.LAT_MAX),
  lon: coordinate(INDIA_BOUNDS.LON_MIN, INDIA_BOUNDS.LON_MAX),
  city: placeName,
  state: placeName,
});

/** Shared CDN cache for 5 min (AQI updates hourly); browsers revalidate after 1 min. */
const AQI_CACHE_CONTROL = "public, max-age=60, s-maxage=300, stale-while-revalidate=600";

/**
 * GET /api/aqi?lat&lon[&city&state] — live Open-Meteo telemetry converted to CPCB NAQI with
 * 24-hour forecast windows. Validation, rate limiting and error mapping live here; data
 * access lives in the Open-Meteo service.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const limited = enforceRateLimit(
    aqiRateLimiter,
    request,
    "Too many AQI lookups. Please wait a moment.",
  );
  if (limited) return limited;

  const params = new URL(request.url).searchParams;
  const parsed = aqiQuerySchema.safeParse({
    lat: params.get("lat") ?? undefined,
    lon: params.get("lon") ?? undefined,
    city: params.get("city") ?? undefined,
    state: params.get("state") ?? undefined,
  });
  if (!parsed.success) {
    return jsonError(
      400,
      "VayuGuide covers locations in India. Please choose an Indian city or town.",
    );
  }

  try {
    const { snapshot, cacheHit } = await getAqiSnapshot(parsed.data);
    return NextResponse.json(snapshot, {
      headers: { "Cache-Control": AQI_CACHE_CONTROL, "X-Cache": cacheHit ? "HIT" : "MISS" },
    });
  } catch (error) {
    return upstreamFailure("aqi", error, "Live AQI service is temporarily unavailable.");
  }
}
