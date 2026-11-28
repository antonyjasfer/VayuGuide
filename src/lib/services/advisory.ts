import { CACHE } from "@/lib/constants";
import { TTLCache } from "@/lib/cache/ttlCache";
import { getServerEnv } from "@/lib/env";
import { getIstHour } from "@/lib/domain/time";
import type { UserProfile } from "@/lib/domain/types";
import type { AqiContextInput, RecommendationsResponsePayload } from "@/lib/schemas";
import { dedupeInFlight } from "./http";
import { generateRecommendations } from "./gemini";

const advisoryCache = new TTLCache<RecommendationsResponsePayload>(
  CACHE.ADVISORY_MAX_ENTRIES,
  CACHE.ADVISORY_TTL_MS,
);

/** Clears cached advisory plans (used by tests). */
export function clearAdvisoryCache(): void {
  advisoryCache.clear();
}

/**
 * Every field that reaches the prompt is part of the key, so a request with forged
 * telemetry can only ever hit its own cache entry, never another user's.
 */
function cacheKeyFor(ctx: AqiContextInput, profile: UserProfile, now: Date): string {
  const env = getServerEnv();
  const mode = env.geminiApiKey ? `${env.aiBaseUrl ?? "google"}:${env.geminiModel}` : "fallback";
  // The IST hour drives the time-of-day rule, so a plan is only reused within the same hour.
  return JSON.stringify([mode, getIstHour(now), ctx, profile]);
}

/**
 * Returns a personalised advisory plan, reusing a cached plan for identical
 * telemetry and profile for 15 minutes, and sharing identical in-flight generations.
 * @param ctx Validated live AQI context.
 * @param profile Validated household profile.
 * @param now Clock override for tests.
 */
export async function getRecommendations(
  ctx: AqiContextInput,
  profile: UserProfile,
  now: Date = new Date(),
): Promise<{ payload: RecommendationsResponsePayload; cacheHit: boolean }> {
  const key = cacheKeyFor(ctx, profile, now);
  const cached = advisoryCache.get(key);
  if (cached.hit && cached.value) {
    return { payload: cached.value, cacheHit: true };
  }
  const payload = await dedupeInFlight(`advisory:${key}`, async () => {
    const fresh = await generateRecommendations(ctx, profile);
    // Fallback plans are cheap to rebuild; caching them would hide Gemini's recovery.
    if (fresh.engine !== "fallback") advisoryCache.set(key, fresh);
    return fresh;
  });
  return { payload, cacheHit: false };
}
