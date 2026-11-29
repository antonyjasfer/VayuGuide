import { NextResponse } from "next/server";
import { z } from "zod";
import { INPUT_LIMITS } from "@/lib/constants";
import { enforceRateLimit, jsonError, upstreamFailure } from "@/lib/http/responses";
import { geocodeRateLimiter } from "@/lib/security/rateLimit";
import { sanitizeUserText } from "@/lib/security/sanitize";
import { searchIndianCities } from "@/lib/services/openMeteo";

const geocodeQuerySchema = z
  .string()
  .max(INPUT_LIMITS.CITY_QUERY_MAX_CHARS)
  .transform((value) => sanitizeUserText(value, INPUT_LIMITS.CITY_QUERY_MAX_CHARS))
  .pipe(z.string().min(INPUT_LIMITS.CITY_QUERY_MIN_CHARS));

/** City lookups barely change: cache at the CDN for a day. */
const GEOCODE_CACHE_CONTROL = "public, max-age=3600, s-maxage=86400";

/**
 * GET /api/geocode?q — Indian city/town search via the keyless Open-Meteo geocoder.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const limited = enforceRateLimit(
    geocodeRateLimiter,
    request,
    "Too many searches. Please wait a moment.",
  );
  if (limited) return limited;

  const parsed = geocodeQuerySchema.safeParse(new URL(request.url).searchParams.get("q") ?? "");
  if (!parsed.success) {
    return jsonError(
      400,
      `Please provide a valid Indian city name (${INPUT_LIMITS.CITY_QUERY_MIN_CHARS}-${INPUT_LIMITS.CITY_QUERY_MAX_CHARS} characters).`,
    );
  }

  try {
    const { results, cacheHit } = await searchIndianCities(parsed.data);
    return NextResponse.json(
      { results },
      { headers: { "Cache-Control": GEOCODE_CACHE_CONTROL, "X-Cache": cacheHit ? "HIT" : "MISS" } },
    );
  } catch (error) {
    return upstreamFailure(
      "geocode",
      error,
      "Unable to search Indian cities right now. Please try again.",
    );
  }
}
