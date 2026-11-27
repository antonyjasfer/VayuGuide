import { NextResponse } from "next/server";
import { TTLCache } from "@/lib/cache/ttlCache";
import { getServerEnv } from "@/lib/env";
import { generateRecommendations } from "@/lib/ai/gemini";
import {
  recommendationsRequestSchema,
  type RecommendationsResponsePayload,
} from "@/lib/ai/schemas";
import { getClientIdentifier, recommendationsRateLimiter } from "@/lib/security/rateLimit";
import { sanitizeErrorMessage } from "@/lib/security/sanitize";

// 15-minute TTL cache for structured recommendations
const recommendationsCache = new TTLCache<RecommendationsResponsePayload>(200, 15 * 60 * 1000);

/**
 * Exposes cache clearing for automated tests.
 */
export function clearRecommendationsCache(): void {
  recommendationsCache.clear();
}

/**
 * Generates grounded Morning/Afternoon/Evening routines, IAQ hacks, and sustainable alternatives.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const clientId = getClientIdentifier(request);
  const limit = recommendationsRateLimiter.check(clientId);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many advisory requests. Please wait a moment and try again." },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  const parsed = recommendationsRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid AQI context or household profile parameters." },
      { status: 400 },
    );
  }

  const { aqiContext, profile } = parsed.data;
  const env = getServerEnv();
  const modeKey = env.geminiApiKey ? `${env.aiBaseUrl ?? "google"}:${env.geminiModel}` : "fallback";
  const aqiBucket = Math.round(aqiContext.cpcbAqi / 10) * 10;
  const cacheKey = [
    modeKey,
    aqiContext.city.toLowerCase(),
    aqiBucket,
    aqiContext.safestOutdoorWindow,
    profile.persona,
    profile.commuteMode,
    profile.dailyDistanceKm,
    profile.purifierStatus,
    profile.sensitivity,
    profile.language,
  ].join("|");

  const cached = recommendationsCache.get(cacheKey);
  if (cached.hit && cached.value) {
    return NextResponse.json(cached.value, {
      status: 200,
      headers: { "X-Cache": "HIT" },
    });
  }

  try {
    const result = await generateRecommendations(aqiContext, profile);
    recommendationsCache.set(cacheKey, result);
    return NextResponse.json(result, {
      status: 200,
      headers: { "X-Cache": "MISS" },
    });
  } catch {
    return NextResponse.json(
      { error: sanitizeErrorMessage("Unable to generate advisory plan right now.") },
      { status: 500 },
    );
  }
}
