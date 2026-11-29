import { describe, expect, it } from "vitest";
import { calculateDirectImpact } from "@/lib/domain/impact";
import type { AqiSnapshot, UserProfile } from "@/lib/domain/types";

const sampleAqi: AqiSnapshot = {
  location: {
    name: "New Delhi",
    state: "Delhi",
    latitude: 28.6139,
    longitude: 77.209,
  },
  cpcbAqi: 332,
  category: "Very Poor",
  dominantPollutant: "PM2.5",
  dominantPollutantId: "pm2_5",
  subIndices: [],
  readings: {
    pm2_5: 162,
    pm10: 260,
    nitrogen_dioxide: 72,
    sulphur_dioxide: 18,
    carbon_monoxide: 1800,
    ozone: 38,
  },
  hourly: [],
  windows: {
    safestOutdoorWindow: {
      startLabel: "02 PM",
      endLabel: "04 PM",
      startHourIst: 14,
      endHourIst: 16,
      avgAqi: 245,
      avgPm25: 103.5,
      reason: "Midday dispersion",
    },
    safeVentilationWindow: {
      startLabel: "02 PM",
      endLabel: "04 PM",
      startHourIst: 14,
      endHourIst: 16,
      avgAqi: 245,
      avgPm25: 103.5,
      reason: "Brief purge",
    },
    peakSmogWindow: {
      startLabel: "08 PM",
      endLabel: "11 PM",
      startHourIst: 14,
      endHourIst: 16,
      avgAqi: 365,
      avgPm25: 205,
      reason: "Evening inversion",
    },
    crossVentilationAdvised: false,
  },
  source: "Open-Meteo Air Quality + CPCB NAQI Formula",
  fetchedAtIso: "2026-11-27T08:30:00.000Z",
  fetchedAtIst: "27 Nov 2026, 02:00 PM IST",
};

describe("Direct health & emission impact calculator", () => {
  it("quantifies substantial PM2.5 inhalation reduction and CO2 savings for car commuters", () => {
    const profile: UserProfile = {
      persona: "commuter",
      commuteMode: "car",
      dailyDistanceKm: 18,
      purifierStatus: "none",
      sensitivity: "none",
      language: "en",
    };

    const impact = calculateDirectImpact(sampleAqi, profile);
    expect(impact.health.baselineInhaledPm25UgDay).toBeGreaterThan(
      impact.health.optimizedInhaledPm25UgDay,
    );
    expect(impact.health.dailyPm25ReductionUg).toBeGreaterThan(0);
    expect(impact.health.exposureReductionPercent).toBeGreaterThan(20);
    expect(impact.emissions.weeklyCo2AvoidedKg).toBeGreaterThan(5);
    expect(impact.emissions.weeklyTailpipePm25AvoidedG).toBeGreaterThan(1);
    expect(impact.assumptions.length).toBeGreaterThanOrEqual(4);
  });

  it("reflects lower baseline indoor infiltration when HEPA purifier is present", () => {
    const noPurifier = calculateDirectImpact(sampleAqi, {
      persona: "family",
      commuteMode: "wfh",
      dailyDistanceKm: 4,
      purifierStatus: "none",
      sensitivity: "elderly_child",
      language: "en",
    });

    const withHepa = calculateDirectImpact(sampleAqi, {
      persona: "family",
      commuteMode: "wfh",
      dailyDistanceKm: 4,
      purifierStatus: "hepa",
      sensitivity: "elderly_child",
      language: "en",
    });

    expect(withHepa.health.baselineInhaledPm25UgDay).toBeLessThan(
      noPurifier.health.baselineInhaledPm25UgDay,
    );
    expect(withHepa.health.optimizedInhaledPm25UgDay).toBeLessThan(
      noPurifier.health.optimizedInhaledPm25UgDay,
    );
  });

  it("handles two-wheeler and transit modes cleanly without negative values", () => {
    const twoWheeler = calculateDirectImpact(sampleAqi, {
      persona: "student",
      commuteMode: "two_wheeler",
      dailyDistanceKm: 12,
      purifierStatus: "diy",
      sensitivity: "none",
      language: "en",
    });
    const transit = calculateDirectImpact(sampleAqi, {
      persona: "community",
      commuteMode: "transit",
      dailyDistanceKm: 15,
      purifierStatus: "none",
      sensitivity: "asthma",
      language: "hi",
    });

    expect(twoWheeler.emissions.weeklyCo2AvoidedKg).toBeGreaterThan(0);
    expect(transit.emissions.weeklyCo2AvoidedKg).toBeGreaterThan(0);
    expect(transit.health.exposureReductionPercent).toBeGreaterThanOrEqual(0);
  });
});
