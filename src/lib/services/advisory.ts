import { CACHE } from "@/lib/constants";
import { TTLCache } from "@/lib/cache/ttlCache";
import { getServerEnv } from "@/lib/env";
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

function cacheKeyFor(ctx: AqiContextInput, profile: UserProfile): string {
  const env = getServerEnv();
  const mode = env.geminiApiKey ? `${env.aiBaseUrl ?? "google"}:${env.geminiModel}` : "fallback";
  const bucket = Math.round(ctx.cpcbAqi / CACHE.ADVISORY_AQI_BUCKET) * CACHE.ADVISORY_AQI_BUCKET;
  return [
    mode,
    ctx.city.toLowerCase(),
    bucket,
    ctx.safestOutdoorWindow,
    ctx.peakSmogWindow,
    profile.persona,
    profile.commuteMode,
    profile.dailyDistanceKm,
    profile.purifierStatus,
    profile.sensitivity,
    profile.language,
  ].join("|");
}

/**
 * Returns a personalised advisory plan, reusing a cached plan for the same city, AQI bucket,
 * forecast windows and profile for 15 minutes, and sharing identical in-flight generations.
 * @param ctx Validated live AQI context.
 * @param profile Validated household profile.
 */
export async function getRecommendations(
  ctx: AqiContextInput,
  profile: UserProfile,
): Promise<{ payload: RecommendationsResponsePayload; cacheHit: boolean }> {
  const key = cacheKeyFor(ctx, profile);
  const cached = advisoryCache.get(key);
  if (cached.hit && cached.value) {
    return { payload: cached.value, cacheHit: true };
  }
  const payload = await dedupeInFlight(`advisory:${key}`, async () => {
    const fresh = await generateRecommendations(ctx, profile);
    advisoryCache.set(key, fresh);
    return fresh;
  });
  return { payload, cacheHit: false };
}
