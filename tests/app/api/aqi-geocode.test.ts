// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as aqiGet } from "@/app/api/aqi/route";
import { GET as geocodeGet } from "@/app/api/geocode/route";
import { GET as healthGet } from "@/app/api/health/route";
import { clearOpenMeteoCaches } from "@/lib/services/openMeteo";
import { aqiRateLimiter, geocodeRateLimiter } from "@/lib/security/rateLimit";
import { openMeteoAqiPayload } from "../../fixtures";

const get = (path: string, ip = "198.51.100.1") =>
  new Request(`http://localhost${path}`, { headers: { "x-forwarded-for": ip } });

beforeEach(() => {
  clearOpenMeteoCaches();
  aqiRateLimiter.clear();
  geocodeRateLimiter.clear();
  vi.stubEnv("GEMINI_API_KEY", "");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("GET /api/health", () => {
  it("reports status and AI mode without exposing secrets", async () => {
    vi.stubEnv("GEMINI_API_KEY", "super-secret-key");
    const res = await healthGet();
    const text = await res.text();
    expect(res.status).toBe(200);
    expect(text).not.toContain("super-secret-key");
    expect(JSON.parse(text)).toMatchObject({ status: "ok", aiMode: "gemini-2.5-flash" });
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });
});

describe("GET /api/aqi", () => {
  it("rejects out-of-range coordinates with 400", async () => {
    expect((await aqiGet(get("/api/aqi?lat=999&lon=77"))).status).toBe(400);
    expect((await aqiGet(get("/api/aqi?lat=abc&lon=77"))).status).toBe(400);
  });

  it("returns a CPCB snapshot with cache headers and serves the second call from cache", async () => {
    const spy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(Response.json(openMeteoAqiPayload()));
    const miss = await aqiGet(get("/api/aqi?lat=28.6139&lon=77.2090&city=New%20Delhi&state=Delhi"));
    expect(miss.status).toBe(200);
    expect(miss.headers.get("X-Cache")).toBe("MISS");
    expect(miss.headers.get("Cache-Control")).toMatch(/s-maxage=\d+/);
    const json = (await miss.json()) as {
      cpcbAqi: number;
      category: string;
      location: { name: string };
    };
    expect(json.category).toBe("Very Poor");
    expect(json.location.name).toBe("New Delhi");
    const hit = await aqiGet(get("/api/aqi?lat=28.6139&lon=77.2090"));
    expect(hit.headers.get("X-Cache")).toBe("HIT");
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("strips control characters from the city label", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json(openMeteoAqiPayload()));
    const res = await aqiGet(get("/api/aqi?lat=26.8&lon=80.9&city=Luck%00now%07"));
    expect(((await res.json()) as { location: { name: string } }).location.name).toBe("Lucknow");
  });

  it("maps an upstream timeout to 504 and other failures to 502, with generic text", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new DOMException("t", "TimeoutError"));
    const timeout = await aqiGet(get("/api/aqi?lat=19.07&lon=72.87"));
    expect(timeout.status).toBe(504);
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response("stack trace", { status: 500 }),
    );
    const failed = await aqiGet(get("/api/aqi?lat=19.08&lon=72.88"));
    expect(failed.status).toBe(502);
    expect(await failed.text()).not.toContain("stack");
  });

  it("rate limits per client IP with 429", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json(openMeteoAqiPayload()));
    let last = 200;
    for (let i = 0; i < 61; i += 1) {
      last = (await aqiGet(get("/api/aqi?lat=28.61&lon=77.2", "198.51.100.77"))).status;
    }
    expect(last).toBe(429);
    expect((await aqiGet(get("/api/aqi?lat=28.61&lon=77.2", "198.51.100.78"))).status).toBe(200);
  });
});

describe("GET /api/geocode", () => {
  it("validates the query length", async () => {
    expect((await geocodeGet(get("/api/geocode?q=a"))).status).toBe(400);
    expect((await geocodeGet(get(`/api/geocode?q=${"x".repeat(81)}`))).status).toBe(400);
  });

  it("returns Indian matches and caches them case-insensitively", async () => {
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json({
        results: [
          {
            id: 1,
            name: "Lucknow",
            latitude: 26.8467,
            longitude: 80.9462,
            country_code: "IN",
            admin1: "Uttar Pradesh",
          },
        ],
      }),
    );
    const miss = await geocodeGet(get("/api/geocode?q=Lucknow"));
    expect(
      ((await miss.json()) as { results: Array<{ displayName: string }> }).results[0]?.displayName,
    ).toBe("Lucknow, Uttar Pradesh");
    const hit = await geocodeGet(get("/api/geocode?q=lucknow"));
    expect(hit.headers.get("X-Cache")).toBe("HIT");
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("maps upstream failure to 502", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("x", { status: 503 }));
    expect((await geocodeGet(get("/api/geocode?q=Pune"))).status).toBe(502);
  });

  it("rate limits per client IP with 429", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ results: [] }));
    let last = 200;
    for (let i = 0; i < 61; i += 1) {
      last = (await geocodeGet(get("/api/geocode?q=Agra", "198.51.100.99"))).status;
    }
    expect(last).toBe(429);
  });
});
