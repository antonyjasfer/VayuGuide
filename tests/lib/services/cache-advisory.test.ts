// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TTLCache } from "@/lib/cache/ttlCache";
import { clearAdvisoryCache, getRecommendations } from "@/lib/services/advisory";
import { clearOpenMeteoCaches, getAqiSnapshot, searchIndianCities } from "@/lib/services/openMeteo";
import { generateFallbackAdvisoryPlan } from "@/lib/domain/advisor";
import { sampleAqiContext, sampleProfile } from "../../fixtures";

const generateContent = vi.fn();
vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = { generateContent };
  },
}));

afterEach(() => vi.unstubAllEnvs());

describe("TTLCache", () => {
  it("expires entries, refreshes recency on read and evicts the least recent", () => {
    const cache = new TTLCache<number>(2, 100);
    cache.set("a", 1, 100, 0);
    cache.set("b", 2, 100, 0);
    expect(cache.get("a", 10)).toEqual({ hit: true, value: 1 });
    cache.set("c", 3, 100, 20);
    expect(cache.get("b", 20).hit).toBe(false);
    expect(cache.get("a", 200).hit).toBe(false);
    cache.set("c", 4, 100, 30);
    expect(cache.get("c", 40)).toEqual({ hit: true, value: 4 });
    cache.pruneExpired(1_000);
    expect(cache.size).toBe(0);
  });
});

describe("advisory cache with Gemini", () => {
  beforeEach(() => {
    clearAdvisoryCache();
    vi.stubEnv("GEMINI_API_KEY", "k");
    vi.stubEnv("AI_BASE_URL", "");
    vi.stubEnv("GEMINI_MODEL", "");
  });

  it("serves an identical request from cache without a second model call", async () => {
    generateContent.mockResolvedValue({
      text: JSON.stringify(generateFallbackAdvisoryPlan(sampleAqiContext, sampleProfile)),
    });
    await getRecommendations(sampleAqiContext, sampleProfile);
    const second = await getRecommendations(sampleAqiContext, sampleProfile);
    expect(second.cacheHit).toBe(true);
    expect(generateContent).toHaveBeenCalledTimes(1);
  });
});

describe("Open-Meteo mapping edge cases", () => {
  beforeEach(() => clearOpenMeteoCaches());
  afterEach(() => vi.restoreAllMocks());

  it("handles UTC timestamps, missing series and an out-of-range current hour", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json({
        current: { time: "2026-11-29T00:00" },
        hourly: { time: ["2026-11-27T10:00Z", "2026-11-27T11:00Z"] },
      }),
    );
    const { snapshot } = await getAqiSnapshot({ lat: 22.5, lon: 88.3 });
    expect(snapshot.cpcbAqi).toBe(0);
    expect(snapshot.hourly).toHaveLength(2);
    expect(snapshot.hourly[0]?.hourIst).toBe(15);
  });

  it("defaults state/country and uses the bare name when it equals the state", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json({
        results: [
          { id: 5, name: "Delhi", latitude: 28.6, longitude: 77.2, admin1: "Delhi" },
          { id: 6, name: "Leh", latitude: 34.1, longitude: 77.5 },
        ],
      }),
    );
    const { results } = await searchIndianCities("de");
    expect(results.map((r) => r.displayName)).toEqual(["Delhi", "Leh, India"]);
    expect(results[1]?.country).toBe("India");
  });
});
