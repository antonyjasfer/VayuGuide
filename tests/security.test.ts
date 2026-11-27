import { describe, expect, it } from "vitest";
import { TTLCache } from "@/lib/cache/ttlCache";
import { SlidingWindowRateLimiter } from "@/lib/security/rateLimit";
import { assertSafeUpstreamUrl, sanitizeUserText } from "@/lib/security/sanitize";
import { chatRequestSchema } from "@/lib/ai/schemas";

describe("Cache, rate limiter, sanitization & SSRF controls", () => {
  it("expires TTL cache entries and evicts oldest entry when full", () => {
    const cache = new TTLCache<string>(2, 1000);
    cache.set("k1", "v1", 1000, 100);
    cache.set("k2", "v2", 1000, 100);
    expect(cache.get("k1", 200)).toEqual({ hit: true, value: "v1" });

    // k1 was refreshed on read, so k2 is now oldest and should be evicted when k3 is added
    cache.set("k3", "v3", 1000, 250);
    expect(cache.size).toBe(2);
    expect(cache.get("k2", 250).hit).toBe(false);
    expect(cache.get("k1", 250).hit).toBe(true);
    expect(cache.get("k3", 1500).hit).toBe(false);
  });

  it("enforces sliding-window rate limits and computes Retry-After", () => {
    const limiter = new SlidingWindowRateLimiter(2, 10_000, 10);
    expect(limiter.check("client-a", 1000).allowed).toBe(true);
    expect(limiter.check("client-a", 2000).allowed).toBe(true);

    const blocked = limiter.check("client-a", 3000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBe(8);

    // After window slides past 1000 + 10_000 = 11_000, requests are allowed again
    expect(limiter.check("client-a", 11_500).allowed).toBe(true);
  });

  it("strips control characters and enforces max length in user text", () => {
    const dirty = "Hello\u0000\u0007   world\u001F!  ";
    expect(sanitizeUserText(dirty, 100)).toBe("Hello world!");
    expect(sanitizeUserText("abcdefghij", 5)).toBe("abcde");
  });

  it("allows only HTTPS Open-Meteo upstream hosts and blocks SSRF attempts", () => {
    expect(() =>
      assertSafeUpstreamUrl(new URL("https://air-quality-api.open-meteo.com/v1/air-quality")),
    ).not.toThrow();
    expect(() =>
      assertSafeUpstreamUrl(new URL("https://geocoding-api.open-meteo.com/v1/search")),
    ).not.toThrow();

    expect(() =>
      assertSafeUpstreamUrl(new URL("http://air-quality-api.open-meteo.com/v1/air-quality")),
    ).toThrow();
    expect(() => assertSafeUpstreamUrl(new URL("https://169.254.169.254/latest"))).toThrow();
    expect(() => assertSafeUpstreamUrl(new URL("https://evil.example.com/api"))).toThrow();
  });

  it("rejects oversized or malformed chat request payloads via Zod", () => {
    const result = chatRequestSchema.safeParse({
      question: "",
      aqiContext: { city: "Delhi" },
      profile: { persona: "unknown" },
    });
    expect(result.success).toBe(false);
  });
});
