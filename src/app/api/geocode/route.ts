import { NextResponse } from "next/server";
import { z } from "zod";
import { TTLCache } from "@/lib/cache/ttlCache";
import type { GeocodeLocation } from "@/lib/domain/types";
import {
  assertSafeUpstreamUrl,
  sanitizeErrorMessage,
  sanitizeUserText,
} from "@/lib/security/sanitize";

const geocodeQuerySchema = z.object({
  q: z.string().trim().min(2, "Enter at least 2 characters").max(80, "Query too long"),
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

// 24-hour TTL for Indian city geocoding results
const geocodeCache = new TTLCache<GeocodeLocation[]>(250, 24 * 60 * 60 * 1000);

/**
 * Exposes cache clearing for automated tests.
 */
export function clearGeocodeCache(): void {
  geocodeCache.clear();
}

/**
 * Searches Indian cities/towns using the keyless Open-Meteo Geocoding API with 24h TTL caching.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const { searchParams } = new URL(request.url);
  const rawQuery = sanitizeUserText(searchParams.get("q") ?? "", 80);

  const parsed = geocodeQuerySchema.safeParse({ q: rawQuery });
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Please provide a valid Indian city name (2-80 characters)." },
      { status: 400 },
    );
  }

  const cacheKey = parsed.data.q.toLowerCase();
  const cached = geocodeCache.get(cacheKey);
  if (cached.hit && cached.value) {
    return NextResponse.json(
      { results: cached.value },
      {
        status: 200,
        headers: { "X-Cache": "HIT" },
      },
    );
  }

  try {
    const upstreamUrl = new URL("https://geocoding-api.open-meteo.com/v1/search");
    upstreamUrl.searchParams.set("name", parsed.data.q);
    upstreamUrl.searchParams.set("count", "8");
    upstreamUrl.searchParams.set("language", "en");
    upstreamUrl.searchParams.set("format", "json");
    upstreamUrl.searchParams.set("countryCode", "IN");

    assertSafeUpstreamUrl(upstreamUrl);

    const response = await fetch(upstreamUrl.toString(), {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });

    if (!response.ok) {
      return NextResponse.json(
        { error: "Location lookup service is temporarily unavailable." },
        { status: 502 },
      );
    }

    const rawJson: unknown = await response.json();
    const validated = openMeteoGeocodeSchema.safeParse(rawJson);
    if (!validated.success) {
      return NextResponse.json(
        { error: "Unexpected response from location lookup service." },
        { status: 502 },
      );
    }

    const mapped: GeocodeLocation[] = (validated.data.results ?? [])
      .filter((item) => !item.country_code || item.country_code.toUpperCase() === "IN")
      .map((item) => {
        const state = item.admin1 ?? "India";
        return {
          id: item.id,
          name: item.name,
          state,
          country: item.country ?? "India",
          latitude: Number(item.latitude.toFixed(4)),
          longitude: Number(item.longitude.toFixed(4)),
          displayName: state && state !== item.name ? `${item.name}, ${state}` : item.name,
        };
      });

    geocodeCache.set(cacheKey, mapped);

    return NextResponse.json(
      { results: mapped },
      {
        status: 200,
        headers: { "X-Cache": "MISS" },
      },
    );
  } catch {
    return NextResponse.json(
      {
        error: sanitizeErrorMessage("Unable to search Indian cities right now. Please try again."),
      },
      { status: 502 },
    );
  }
}
