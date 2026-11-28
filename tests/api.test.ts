// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as healthGet } from "@/app/api/health/route";
import { GET as geocodeGet, clearGeocodeCache } from "@/app/api/geocode/route";
import { GET as aqiGet, clearAqiCache } from "@/app/api/aqi/route";
import {
  POST as recommendationsPost,
  clearRecommendationsCache,
} from "@/app/api/recommendations/route";
import { POST as chatPost } from "@/app/api/chat/route";
import { chatRateLimiter, recommendationsRateLimiter } from "@/lib/security/rateLimit";

const sampleAqiContext = {
  city: "New Delhi",
  state: "Delhi",
  latitude: 28.6139,
  longitude: 77.209,
  cpcbAqi: 325,
  category: "Very Poor" as const,
  dominantPollutant: "PM2.5",
  pm25: 152,
  pm10: 240,
  no2: 65,
  safestOutdoorWindow: "02 PM–04 PM",
  safeVentilationWindow: "02 PM–04 PM",
  peakSmogWindow: "08 PM–11 PM",
  crossVentilationAdvised: false,
  fetchedAtIst: "27 Nov 2026, 02:15 PM IST",
};

const sampleProfile = {
  persona: "family" as const,
  commuteMode: "car" as const,
  dailyDistanceKm: 14,
  purifierStatus: "hepa" as const,
  sensitivity: "elderly_child" as const,
  language: "en" as const,
};

describe("API routes", () => {
  beforeEach(() => {
    clearGeocodeCache();
    clearAqiCache();
    clearRecommendationsCache();
    recommendationsRateLimiter.clear();
    chatRateLimiter.clear();
    vi.stubEnv("GEMINI_API_KEY", "");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("returns ok from /api/health without exposing secrets", async () => {
    const res = await healthGet();
    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string; aiMode: string };
    expect(body.status).toBe("ok");
    expect(body.aiMode).toBe("deterministic-fallback");
  });

  it("validates query, caches hits, and handles upstream failures on /api/geocode", async () => {
    const badRes = await geocodeGet(new Request("http://localhost/api/geocode?q=a"));
    expect(badRes.status).toBe(400);

    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          results: [
            {
              id: 1264527,
              name: "Lucknow",
              latitude: 26.8467,
              longitude: 80.9462,
              country: "India",
              country_code: "IN",
              admin1: "Uttar Pradesh",
            },
          ],
        }),
        { status: 200 },
      ),
    );

    const missRes = await geocodeGet(new Request("http://localhost/api/geocode?q=Lucknow"));
    expect(missRes.status).toBe(200);
    expect(missRes.headers.get("X-Cache")).toBe("MISS");
    const missJson = (await missRes.json()) as { results: Array<{ displayName: string }> };
    expect(missJson.results[0]?.displayName).toBe("Lucknow, Uttar Pradesh");

    const hitRes = await geocodeGet(new Request("http://localhost/api/geocode?q=lucknow"));
    expect(hitRes.status).toBe(200);
    expect(hitRes.headers.get("X-Cache")).toBe("HIT");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    clearGeocodeCache();
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response("Upstream error", { status: 500 }),
    );
    const failRes = await geocodeGet(new Request("http://localhost/api/geocode?q=Pune"));
    expect(failRes.status).toBe(502);
  });

  it("computes live CPCB AQI, caches by rounded coords, and handles timeouts on /api/aqi", async () => {
    const invalidRes = await aqiGet(new Request("http://localhost/api/aqi?lat=999&lon=77"));
    expect(invalidRes.status).toBe(400);

    const hours = Array.from(
      { length: 24 },
      (_, idx) => `2026-11-27T${String(idx).padStart(2, "0")}:00`,
    );
    const pm25Series = hours.map((_, idx) => (idx >= 13 && idx <= 15 ? 45 : 155));
    const pm10Series = hours.map(() => 210);

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          current: {
            time: "2026-11-27T14:00",
            pm2_5: 155,
            pm10: 210,
            nitrogen_dioxide: 60,
            sulphur_dioxide: 15,
            carbon_monoxide: 1400,
            ozone: 42,
            us_aqi: 205,
            european_aqi: 110,
          },
          hourly: {
            time: hours,
            pm2_5: pm25Series,
            pm10: pm10Series,
          },
        }),
        { status: 200 },
      ),
    );

    const missRes = await aqiGet(
      new Request("http://localhost/api/aqi?lat=28.6139&lon=77.2090&city=New%20Delhi&state=Delhi"),
    );
    expect(missRes.status).toBe(200);
    expect(missRes.headers.get("X-Cache")).toBe("MISS");
    const aqiJson = (await missRes.json()) as {
      cpcbAqi: number;
      category: string;
      source: string;
      fetchedAtIst: string;
    };
    expect(aqiJson.cpcbAqi).toBeGreaterThan(300);
    expect(aqiJson.category).toBe("Very Poor");
    expect(aqiJson.source).toBe("Open-Meteo Air Quality + CPCB NAQI Formula");
    expect(aqiJson.fetchedAtIst).toContain("IST");

    const hitRes = await aqiGet(
      new Request("http://localhost/api/aqi?lat=28.6139&lon=77.2090&city=New%20Delhi&state=Delhi"),
    );
    expect(hitRes.status).toBe(200);
    expect(hitRes.headers.get("X-Cache")).toBe("HIT");

    clearAqiCache();
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(
      new DOMException("Timed out", "TimeoutError"),
    );
    const timeoutRes = await aqiGet(new Request("http://localhost/api/aqi?lat=19.07&lon=72.87"));
    expect(timeoutRes.status).toBe(502);
  });

  it("serves fallback recommendations, caches them, and enforces 429 rate limiting", async () => {
    const badRes = await recommendationsPost(
      new Request("http://localhost/api/recommendations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{bad-json",
      }),
    );
    expect(badRes.status).toBe(400);

    const reqInit = () =>
      new Request("http://localhost/api/recommendations", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "203.0.113.10",
        },
        body: JSON.stringify({ aqiContext: sampleAqiContext, profile: sampleProfile }),
      });

    const first = await recommendationsPost(reqInit());
    expect(first.status).toBe(200);
    expect(first.headers.get("X-Cache")).toBe("MISS");
    const body = (await first.json()) as {
      engine: string;
      engineBadge: string;
      plan: { routine: unknown[] };
    };
    expect(body.engine).toBe("fallback");
    expect(body.engineBadge).toContain("Fallback");
    expect(body.plan.routine).toHaveLength(3);

    const second = await recommendationsPost(reqInit());
    expect(second.status).toBe(200);
    expect(second.headers.get("X-Cache")).toBe("HIT");

    let rateLimitedResponse: Response | null = null;
    for (let i = 0; i < 22; i += 1) {
      const res = await recommendationsPost(reqInit());
      if (res.status === 429) {
        rateLimitedResponse = res;
        break;
      }
    }
    expect(rateLimitedResponse).not.toBeNull();
    expect(rateLimitedResponse?.headers.get("Retry-After")).toBeTruthy();
  });

  it("answers grounded chat questions in fallback mode and enforces rate limiting", async () => {
    const reqInit = () =>
      new Request("http://localhost/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": "203.0.113.20",
        },
        body: JSON.stringify({
          question: "Is it safe for my kids to play outside at 5 PM?",
          history: [],
          aqiContext: sampleAqiContext,
          profile: sampleProfile,
        }),
      });

    const res = await chatPost(reqInit());
    expect(res.status).toBe(200);
    const json = (await res.json()) as { engine: string; answer: string };
    expect(json.engine).toBe("fallback");
    expect(json.answer).toContain("New Delhi");
    expect(json.answer).toContain("325");

    let blocked: Response | null = null;
    for (let i = 0; i < 32; i += 1) {
      const next = await chatPost(reqInit());
      if (next.status === 429) {
        blocked = next;
        break;
      }
    }
    expect(blocked).not.toBeNull();
    expect(blocked?.headers.get("Retry-After")).toBeTruthy();
  });

  it("rejects malformed JSON and empty sanitized chat inputs with 400", async () => {
    const badJson = await chatPost(
      new Request("http://localhost/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.55" },
        body: "{bad",
      }),
    );
    expect(badJson.status).toBe(400);

    const invalidPayload = await chatPost(
      new Request("http://localhost/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.55" },
        body: JSON.stringify({
          question: "\u0000\u0007",
          history: [],
          aqiContext: sampleAqiContext,
          profile: sampleProfile,
        }),
      }),
    );
    expect(invalidPayload.status).toBe(400);

    const badRecPayload = await recommendationsPost(
      new Request("http://localhost/api/recommendations", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.55" },
        body: JSON.stringify({ aqiContext: {}, profile: {} }),
      }),
    );
    expect(badRecPayload.status).toBe(400);
  });
});
