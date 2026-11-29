import { RATE_LIMIT } from "@/lib/constants";

/** Outcome of one rate-limit check. */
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
   * Checks a request for the client and records it only when allowed (rejected requests do not
   * extend the window).
   * @param clientKey Client identifier from {@link getClientIdentifier}.
   * @param now Clock override for tests.
   * @returns Whether the request is allowed, the remaining budget and the Retry-After seconds.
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

const MAX_IP_LENGTH = 64;
const DEFAULT_TRUSTED_PROXY_HOPS = 1;

function boundedIp(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed && trimmed.length <= MAX_IP_LENGTH ? trimmed : undefined;
}

function trustedProxyHops(): number {
  const parsed = Number.parseInt(process.env.TRUSTED_PROXY_HOPS ?? "", 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : DEFAULT_TRUSTED_PROXY_HOPS;
}

/**
 * Derives the rate-limit key from headers a client cannot forge:
 * 1. `x-vercel-forwarded-for`, only when running on Vercel (its edge overwrites client values);
 * 2. the X-Forwarded-For entry appended by our own proxy — counted from the right by
 *    `TRUSTED_PROXY_HOPS` (default 1, e.g. Cloud Run's front end) — never the client-supplied
 *    leftmost entry;
 * 3. `x-real-ip`; otherwise one shared bucket.
 * @param request Incoming request.
 */
export function getClientIdentifier(request: Request): string {
  // Only Vercel's edge overwrites this header; anywhere else a client could forge it.
  if (process.env.VERCEL) {
    const vercel = boundedIp(request.headers.get("x-vercel-forwarded-for")?.split(",")[0]);
    if (vercel) return vercel;
  }
  const chain = (request.headers.get("x-forwarded-for") ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
  const fromProxy = boundedIp(chain[chain.length - trustedProxyHops()]);
  if (fromProxy) return fromProxy;
  return boundedIp(request.headers.get("x-real-ip")) ?? "unknown-client";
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
