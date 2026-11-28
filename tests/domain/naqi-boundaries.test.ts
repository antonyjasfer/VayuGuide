import { describe, expect, it } from "vitest";
import { calculateSubIndex, getCategoryMetadata } from "@/lib/domain/naqi";
import type { PollutantId } from "@/lib/domain/types";

/**
 * Official CPCB NAQI band upper limits (concentration → sub-index), written out
 * independently of the implementation so a typo in the production table fails here.
 */
const OFFICIAL_BAND_UPPER_LIMITS: Record<PollutantId, ReadonlyArray<readonly [number, number]>> = {
  pm2_5: [
    [30, 50],
    [60, 100],
    [90, 200],
    [120, 300],
    [250, 400],
    [380, 500],
  ],
  pm10: [
    [50, 50],
    [100, 100],
    [250, 200],
    [350, 300],
    [430, 400],
    [510, 500],
  ],
  nitrogen_dioxide: [
    [40, 50],
    [80, 100],
    [180, 200],
    [280, 300],
    [400, 400],
    [520, 500],
  ],
  sulphur_dioxide: [
    [40, 50],
    [80, 100],
    [380, 200],
    [800, 300],
    [1600, 400],
    [2400, 500],
  ],
  carbon_monoxide: [
    [1, 50],
    [2, 100],
    [10, 200],
    [17, 300],
    [34, 400],
    [51, 500],
  ],
  ozone: [
    [50, 50],
    [100, 100],
    [168, 200],
    [208, 300],
    [748, 400],
    [1000, 500],
  ],
};
const NEXT_BAND_START_INDEX = [51, 101, 201, 301, 401] as const;
const EPSILON = 0.001;

describe("CPCB NAQI sub-index at every official breakpoint", () => {
  for (const [pollutant, bands] of Object.entries(OFFICIAL_BAND_UPPER_LIMITS)) {
    const id = pollutant as PollutantId;
    it(`${id}: starts at 0 and maps each band ceiling to its index ceiling`, () => {
      expect(calculateSubIndex(id, 0)).toBe(0);
      for (const [concentration, index] of bands) {
        expect(calculateSubIndex(id, concentration)).toBe(index);
      }
    });

    it(`${id}: just above each ceiling enters the next band`, () => {
      bands.slice(0, -1).forEach(([concentration], bandIndex) => {
        expect(calculateSubIndex(id, concentration + EPSILON)).toBe(
          NEXT_BAND_START_INDEX[bandIndex],
        );
      });
    });

    it(`${id}: caps at 500 above the final breakpoint`, () => {
      const last = bands[bands.length - 1];
      expect(last).toBeDefined();
      expect(calculateSubIndex(id, (last?.[0] ?? 0) * 3)).toBe(500);
    });
  }
});

describe("CPCB category boundaries", () => {
  const cases: ReadonlyArray<readonly [number, string]> = [
    [0, "Good"],
    [50, "Good"],
    [51, "Satisfactory"],
    [100, "Satisfactory"],
    [101, "Moderate"],
    [200, "Moderate"],
    [201, "Poor"],
    [300, "Poor"],
    [301, "Very Poor"],
    [400, "Very Poor"],
    [401, "Severe"],
    [500, "Severe"],
  ];
  it.each(cases)("AQI %i is %s", (aqi, category) => {
    expect(getCategoryMetadata(aqi).category).toBe(category);
  });
});
