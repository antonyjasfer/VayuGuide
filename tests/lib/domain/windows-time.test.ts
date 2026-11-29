import { describe, expect, it } from "vitest";
import { analyzeHourlyWindows } from "@/lib/domain/windows";
import { formatIstTimestamp, getIstHourInfo } from "@/lib/domain/time";
import { makeHour } from "../../fixtures";

describe("analyzeHourlyWindows edge cases", () => {
  it("uses winter defaults (2–4 PM safest, 6–9 AM peak) with fewer than three points", () => {
    const windows = analyzeHourlyWindows([makeHour(10, 180, 95)]);
    expect(windows.safestOutdoorWindow).toMatchObject({
      startHourIst: 14,
      endHourIst: 16,
      avgAqi: 180,
    });
    expect(windows.peakSmogWindow).toMatchObject({ startHourIst: 6, endHourIst: 9 });
    expect(windows.crossVentilationAdvised).toBe(false);
  });

  it("defaults to AQI 100 / PM2.5 50 with no data, which allows cross-ventilation", () => {
    const windows = analyzeHourlyWindows([]);
    expect(windows.safestOutdoorWindow.avgAqi).toBe(100);
    expect(windows.crossVentilationAdvised).toBe(true);
  });

  it("falls back to the cleanest slot overall when no daylight hours exist", () => {
    const night = [
      makeHour(22, 200, 100),
      makeHour(23, 150, 60),
      makeHour(0, 160, 70),
      makeHour(1, 220, 120),
    ];
    const windows = analyzeHourlyWindows(night);
    expect(windows.safestOutdoorWindow.startHourIst).toBe(23);
    expect(windows.safeVentilationWindow.reason).toMatch(/cross-ventilation/);
  });

  it("recommends only a brief purge when even the cleanest slot is dirty", () => {
    const smoggy = [makeHour(12, 340, 160), makeHour(13, 330, 150), makeHour(14, 350, 170)];
    expect(analyzeHourlyWindows(smoggy).safeVentilationWindow.reason).toMatch(/10-minute/);
  });
});

describe("IST helpers", () => {
  it("parses ISO timestamps into IST hour and label", () => {
    expect(getIstHourInfo("2026-11-27T14:00:00+05:30")).toEqual({
      hourIst: 14,
      hourLabelIst: "02 PM",
    });
  });

  it("returns noon for invalid timestamps", () => {
    expect(getIstHourInfo("not-a-date")).toEqual({ hourIst: 12, hourLabelIst: "12 PM" });
  });

  it("suffixes formatted timestamps with IST", () => {
    expect(formatIstTimestamp(new Date("2026-11-27T08:30:00Z"))).toMatch(
      /27 Nov 2026.*02:00.*IST$/i,
    );
  });
});
