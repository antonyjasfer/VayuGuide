import { describe, expect, it } from "vitest";
import { calculateSubIndex, computeCpcbNaqi, getCategoryMetadata } from "@/lib/domain/naqi";
import { formatIstTimestamp } from "@/lib/domain/time";
import { analyzeHourlyWindows } from "@/lib/domain/windows";
import type { HourlyAqiPoint } from "@/lib/domain/types";

describe("CPCB NAQI calculator", () => {
  it("computes exact PM2.5 sub-indices across official CPCB breakpoints", () => {
    expect(calculateSubIndex("pm2_5", 0)).toBe(0);
    expect(calculateSubIndex("pm2_5", 30)).toBe(50);
    expect(calculateSubIndex("pm2_5", 60)).toBe(100);
    expect(calculateSubIndex("pm2_5", 90)).toBe(200);
    expect(calculateSubIndex("pm2_5", 120)).toBe(300);
    expect(calculateSubIndex("pm2_5", 250)).toBe(400);
    expect(calculateSubIndex("pm2_5", 380)).toBe(500);
    expect(calculateSubIndex("pm2_5", 500)).toBe(500);
  });

  it("handles negative, zero, and non-finite inputs safely", () => {
    expect(calculateSubIndex("pm10", -15)).toBe(0);
    expect(calculateSubIndex("ozone", Number.NaN)).toBe(0);
    expect(calculateSubIndex("nitrogen_dioxide", Number.POSITIVE_INFINITY)).toBe(0);
  });

  it("converts Open-Meteo CO (µg/m³) to mg/m³ and detects dominant pollutant", () => {
    const result = computeCpcbNaqi({
      pm2_5: 145, // Very Poor (~319)
      pm10: 210, // Moderate (~174)
      nitrogen_dioxide: 65, // Satisfactory (~82)
      sulphur_dioxide: 20, // Good (25)
      carbon_monoxide: 2000, // 2.0 mg/m³ -> 100
      ozone: 45, // Good (45)
    });

    expect(result.dominantPollutantId).toBe("pm2_5");
    expect(result.dominantPollutant).toBe("PM2.5");
    expect(result.category).toBe("Very Poor");
    expect(result.cpcbAqi).toBeGreaterThanOrEqual(301);
    expect(result.cpcbAqi).toBeLessThanOrEqual(400);

    const coSubIndex = result.subIndices.find((item) => item.pollutant === "carbon_monoxide");
    expect(coSubIndex?.concentration).toBe(2);
    expect(coSubIndex?.unit).toBe("mg/m³");
    expect(coSubIndex?.subIndex).toBe(100);
  });

  it("handles all-null readings gracefully", () => {
    const result = computeCpcbNaqi({
      pm2_5: null,
      pm10: null,
      nitrogen_dioxide: null,
      sulphur_dioxide: null,
      carbon_monoxide: null,
      ozone: null,
    });
    expect(result.cpcbAqi).toBe(0);
    expect(result.category).toBe("Good");
    expect(result.subIndices).toHaveLength(0);
  });

  it("maps CPCB AQI ranges to all 6 categories", () => {
    expect(getCategoryMetadata(40).category).toBe("Good");
    expect(getCategoryMetadata(85).category).toBe("Satisfactory");
    expect(getCategoryMetadata(150).category).toBe("Moderate");
    expect(getCategoryMetadata(260).category).toBe("Poor");
    expect(getCategoryMetadata(340).category).toBe("Very Poor");
    expect(getCategoryMetadata(450).category).toBe("Severe");
  });

  it("identifies safest daytime outdoor window and peak smog window from 24h curve", () => {
    const hourly: HourlyAqiPoint[] = Array.from({ length: 24 }, (_, hour) => {
      const isAfternoon = hour >= 13 && hour <= 15;
      const isEveningPeak = hour >= 19 && hour <= 22;
      const pm25 = isAfternoon ? 45 : isEveningPeak ? 190 : 110;
      const aqi = calculateSubIndex("pm2_5", pm25);
      return {
        timeIso: `2026-11-27T${String(hour).padStart(2, "0")}:00`,
        hourIst: hour,
        hourLabelIst: `${hour === 0 ? 12 : hour > 12 ? hour - 12 : hour} ${hour >= 12 ? "PM" : "AM"}`,
        pm2_5: pm25,
        pm10: pm25 * 1.4,
        cpcbAqi: aqi,
        category: getCategoryMetadata(aqi).category,
      };
    });

    const windows = analyzeHourlyWindows(hourly);
    expect(windows.safestOutdoorWindow.avgPm25).toBe(45);
    expect(windows.crossVentilationAdvised).toBe(true);
    expect(windows.peakSmogWindow.avgPm25).toBe(190);
  });

  it("formats IST timestamps cleanly", () => {
    const formatted = formatIstTimestamp(new Date("2026-11-27T08:30:00Z"));
    expect(formatted).toContain("IST");
  });
});
