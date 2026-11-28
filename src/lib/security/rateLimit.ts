import { RATE_LIMIT } from "@/lib/constants";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * Bounded in-memory sliding-window rate limiter for API routes.
 */
export class SlidingWindowRateLimiter {
  private readonly hits = new Map<string, number[]>();
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly maxClients: number;

  /**
   * Creates a sliding-window rate limiter.
   * @param maxRequests Maximum requests allowed within the window.
   * @param windowMs Sliding window duration in milliseconds.
   * @param maxClients Maximum distinct client keys tracked in memory.
   */
  constructor(maxRequests: number, windowMs: number, maxClients: number = 1000) {
    this.maxRequests = Math.max(1, maxRequests);
    this.windowMs = Math.max(1000, windowMs);
    this.maxClients = Math.max(10, maxClients);
  }

  /**
   * Checks and records a request for the given client identifier.
   */
  check(clientKey: string, now: number = Date.now()): RateLimitResult {
    const windowStart = now - this.windowMs;
    const existing = this.hits.get(clientKey) ?? [];
    const recent = existing.filter((timestamp) => timestamp > windowStart);

    if (recent.length >= this.maxRequests) {
      const oldestInWindow = recent[0] ?? now;
      const retryAfterMs = Math.max(1000, oldestInWindow + this.windowMs - now);
      this.hits.set(clientKey, recent);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
      };
    }

    if (!this.hits.has(clientKey) && this.hits.size >= this.maxClients) {
      const oldestClient = this.hits.keys().next().value;
      if (oldestClient !== undefined) {
        this.hits.delete(oldestClient);
      }
    }

    recent.push(now);
    this.hits.delete(clientKey);
    this.hits.set(clientKey, recent);

    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - recent.length),
      retryAfterSeconds: 0,
    };
  }

  /**
   * Clears all recorded client timestamps.
   */
  clear(): void {
    this.hits.clear();
  }
}

/**
 * Extracts a bounded client identifier from request headers without trusting spoofed long strings.
 */
export function getClientIdentifier(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const firstIp = forwarded.split(",")[0]?.trim();
    if (firstIp && firstIp.length <= 64) {
      return firstIp;
    }
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp && realIp.length <= 64) {
    return realIp;
  }
  return "local-client";
}

function limiterFor(maxRequests: number): SlidingWindowRateLimiter {
  return new SlidingWindowRateLimiter(maxRequests, RATE_LIMIT.WINDOW_MS, RATE_LIMIT.MAX_CLIENTS);
}

/** Gemini-backed advisory plans: the most expensive route. */
export const recommendationsRateLimiter = limiterFor(RATE_LIMIT.RECOMMENDATIONS);
/** Grounded chat questions. */
export const chatRateLimiter = limiterFor(RATE_LIMIT.CHAT);
/** Live AQI lookups (proxied to Open-Meteo). */
export const aqiRateLimiter = limiterFor(RATE_LIMIT.AQI);
/** City search (proxied to Open-Meteo geocoding). */
export const geocodeRateLimiter = limiterFor(RATE_LIMIT.GEOCODE);
