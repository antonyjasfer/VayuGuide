// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearOpenMeteoCaches, getAqiSnapshot, searchIndianCities } from "@/lib/services/openMeteo";

function aqiPayload() {
  const time = Array.from({ length: 30 }, (_, i) => {
    const day = 27 + Math.floor((10 + i) / 24);
    return `2026-11-${day}T${String((10 + i) % 24).padStart(2, "0")}:00`;
  });
  return {
    current: {
      time: "2026-11-27T10:00",
      pm2_5: 140,
      pm10: 220,
      nitrogen_dioxide: 60,
      sulphur_dioxide: 12,
      carbon_monoxide: 1400,
      ozone: 30,
    },
    hourly: {
      time,
      pm2_5: time.map((_, i) => 80 + (i % 12) * 8),
      pm10: time.map(() => 180),
    },
  };
}

beforeEach(() => clearOpenMeteoCaches());
afterEach(() => vi.restoreAllMocks());

describe("getAqiSnapshot", () => {
  it("computes CPCB NAQI, 24 forecast hours and windows with hour metadata", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json(aqiPayload()));
    const { snapshot, cacheHit } = await getAqiSnapshot({ lat: 28.61, lon: 77.21, city: "Delhi" });
    expect(cacheHit).toBe(false);
    expect(snapshot.cpcbAqi).toBeGreaterThan(300);
    expect(snapshot.hourly).toHaveLength(24);
    expect(snapshot.windows.peakSmogWindow.startHourIst).toBeGreaterThanOrEqual(0);
    expect(snapshot.location.name).toBe("Delhi");
  });

  it("dedupes concurrent identical lookups into one upstream call and then caches", async () => {
    const spy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async () => Response.json(aqiPayload()));
    await Promise.all([
      getAqiSnapshot({ lat: 19.07, lon: 72.87 }),
      getAqiSnapshot({ lat: 19.07, lon: 72.87 }),
    ]);
    const third = await getAqiSnapshot({ lat: 19.071, lon: 72.872, city: "Mumbai" });
    expect(spy).toHaveBeenCalledTimes(1);
    expect(third.cacheHit).toBe(true);
    expect(third.snapshot.location.name).toBe("Mumbai");
  });

  it("labels unnamed coordinates and defaults the state", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json(aqiPayload()));
    const { snapshot } = await getAqiSnapshot({ lat: 12.97, lon: 77.59 });
    expect(snapshot.location.name).toContain("12.97");
    expect(snapshot.location.state).toBe("India");
  });
});

describe("searchIndianCities", () => {
  it("keeps only Indian results, formats display names and caches case-insensitively", async () => {
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json({
        results: [
          {
            id: 1,
            name: "Patna",
            latitude: 25.5941,
            longitude: 85.1376,
            country_code: "IN",
            admin1: "Bihar",
          },
          { id: 2, name: "Patna", latitude: 1, longitude: 1, country_code: "US" },
          { id: 3, name: "Delhi", latitude: 28.6, longitude: 77.2, admin1: "Delhi" },
        ],
      }),
    );
    const first = await searchIndianCities("Patna");
    expect(first.results.map((r) => r.displayName)).toEqual(["Patna, Bihar", "Delhi"]);
    const second = await searchIndianCities("patna");
    expect(second.cacheHit).toBe(true);
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("returns an empty list when the upstream has no matches", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({}));
    await expect(searchIndianCities("Nowhere")).resolves.toEqual({ results: [], cacheHit: false });
  });
});
