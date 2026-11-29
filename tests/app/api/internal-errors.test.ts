// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { setLogSink } from "@/lib/log";
import { UpstreamError } from "@/lib/services/http";

const getAqiSnapshot = vi.fn();
const searchIndianCities = vi.fn();
vi.mock("@/lib/services/openMeteo", () => ({ getAqiSnapshot, searchIndianCities }));

const { GET: aqiGet } = await import("@/app/api/aqi/route");
const { GET: geocodeGet } = await import("@/app/api/geocode/route");

afterEach(() => {
  setLogSink(null);
  vi.resetAllMocks();
});

const aqiReq = () =>
  new Request("http://localhost/api/aqi?lat=28.6&lon=77.2", {
    headers: { "x-forwarded-for": "198.51.100.200" },
  });
const geoReq = () =>
  new Request("http://localhost/api/geocode?q=Pune", {
    headers: { "x-forwarded-for": "198.51.100.201" },
  });

describe("route error mapping", () => {
  it("keeps upstream failures as 502 and timeouts as 504", async () => {
    getAqiSnapshot.mockRejectedValueOnce(new UpstreamError("http", "x"));
    expect((await aqiGet(aqiReq())).status).toBe(502);
    searchIndianCities.mockRejectedValueOnce(new UpstreamError("timeout", "x"));
    expect((await geocodeGet(geoReq())).status).toBe(504);
  });

  it("reports our own bugs as a generic 500 and logs them without user data", async () => {
    const lines: string[] = [];
    setLogSink((_level, line) => lines.push(line));
    getAqiSnapshot.mockRejectedValueOnce(new TypeError("cannot read x of undefined"));
    const res = await aqiGet(aqiReq());
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({
      error: "Something went wrong on our side. Please try again.",
    });
    expect(JSON.parse(lines[0] ?? "{}")).toMatchObject({
      event: "internal_error",
      route: "aqi",
      code: "TypeError",
    });
    expect(lines.join()).not.toMatch(/198\.51\.100|28\.6/);
  });
});
