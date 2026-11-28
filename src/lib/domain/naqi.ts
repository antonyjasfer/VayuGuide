import { AQI_BAND } from "@/lib/constants";
import type { CpcbCategory, PollutantId, PollutantReadings, PollutantSubIndex } from "./types";

interface Breakpoint {
  readonly bLo: number;
  readonly bHi: number;
  readonly iLo: number;
  readonly iHi: number;
}

/**
 * Official Indian CPCB National Air Quality Index (NAQI) breakpoint table.
 * Units: µg/m³ for all pollutants except carbon monoxide (mg/m³).
 */
const CPCB_BREAKPOINTS: Readonly<Record<PollutantId, readonly Breakpoint[]>> = {
  pm2_5: [
    { bLo: 0, bHi: 30, iLo: 0, iHi: 50 },
    { bLo: 30, bHi: 60, iLo: 51, iHi: 100 },
    { bLo: 60, bHi: 90, iLo: 101, iHi: 200 },
    { bLo: 90, bHi: 120, iLo: 201, iHi: 300 },
    { bLo: 120, bHi: 250, iLo: 301, iHi: 400 },
    { bLo: 250, bHi: 380, iLo: 401, iHi: 500 },
  ],
  pm10: [
    { bLo: 0, bHi: 50, iLo: 0, iHi: 50 },
    { bLo: 50, bHi: 100, iLo: 51, iHi: 100 },
    { bLo: 100, bHi: 250, iLo: 101, iHi: 200 },
    { bLo: 250, bHi: 350, iLo: 201, iHi: 300 },
    { bLo: 350, bHi: 430, iLo: 301, iHi: 400 },
    { bLo: 430, bHi: 510, iLo: 401, iHi: 500 },
  ],
  nitrogen_dioxide: [
    { bLo: 0, bHi: 40, iLo: 0, iHi: 50 },
    { bLo: 40, bHi: 80, iLo: 51, iHi: 100 },
    { bLo: 80, bHi: 180, iLo: 101, iHi: 200 },
    { bLo: 180, bHi: 280, iLo: 201, iHi: 300 },
    { bLo: 280, bHi: 400, iLo: 301, iHi: 400 },
    { bLo: 400, bHi: 520, iLo: 401, iHi: 500 },
  ],
  sulphur_dioxide: [
    { bLo: 0, bHi: 40, iLo: 0, iHi: 50 },
    { bLo: 40, bHi: 80, iLo: 51, iHi: 100 },
    { bLo: 80, bHi: 380, iLo: 101, iHi: 200 },
    { bLo: 380, bHi: 800, iLo: 201, iHi: 300 },
    { bLo: 800, bHi: 1600, iLo: 301, iHi: 400 },
    { bLo: 1600, bHi: 2400, iLo: 401, iHi: 500 },
  ],
  carbon_monoxide: [
    { bLo: 0, bHi: 1, iLo: 0, iHi: 50 },
    { bLo: 1, bHi: 2, iLo: 51, iHi: 100 },
    { bLo: 2, bHi: 10, iLo: 101, iHi: 200 },
    { bLo: 10, bHi: 17, iLo: 201, iHi: 300 },
    { bLo: 17, bHi: 34, iLo: 301, iHi: 400 },
    { bLo: 34, bHi: 51, iLo: 401, iHi: 500 },
  ],
  ozone: [
    { bLo: 0, bHi: 50, iLo: 0, iHi: 50 },
    { bLo: 50, bHi: 100, iLo: 51, iHi: 100 },
    { bLo: 100, bHi: 168, iLo: 101, iHi: 200 },
    { bLo: 168, bHi: 208, iLo: 201, iHi: 300 },
    { bLo: 208, bHi: 748, iLo: 301, iHi: 400 },
    { bLo: 748, bHi: 1000, iLo: 401, iHi: 500 },
  ],
};

/** Display order and metadata for each pollutant. */
export const POLLUTANTS: ReadonlyArray<{
  readonly id: PollutantId;
  readonly label: string;
  readonly unit: string;
}> = [
  { id: "pm2_5", label: "PM2.5", unit: "µg/m³" },
  { id: "pm10", label: "PM10", unit: "µg/m³" },
  { id: "nitrogen_dioxide", label: "NO₂", unit: "µg/m³" },
  { id: "sulphur_dioxide", label: "SO₂", unit: "µg/m³" },
  { id: "carbon_monoxide", label: "CO", unit: "mg/m³" },
  { id: "ozone", label: "O₃", unit: "µg/m³" },
];

/** Open-Meteo reports CO in µg/m³; the CPCB formula needs mg/m³. */
const MICROGRAMS_PER_MILLIGRAM = 1000;

/**
 * Computes the CPCB NAQI sub-index (0–500) for one pollutant concentration
 * using linear interpolation inside the matching breakpoint band.
 * @param pollutant Pollutant identifier.
 * @param concentration Concentration in CPCB units (mg/m³ for CO, µg/m³ otherwise).
 * @returns Rounded sub-index, 0 for non-finite or non-positive input, capped at 500.
 */
export function calculateSubIndex(pollutant: PollutantId, concentration: number): number {
  if (!Number.isFinite(concentration) || concentration <= 0) {
    return 0;
  }
  const band = CPCB_BREAKPOINTS[pollutant].find((bp) => concentration <= bp.bHi);
  if (band === undefined) {
    return AQI_BAND.SCALE_MAX;
  }
  const value =
    ((band.iHi - band.iLo) / (band.bHi - band.bLo)) * (concentration - band.bLo) + band.iLo;
  return Math.min(AQI_BAND.SCALE_MAX, Math.max(0, Math.round(value)));
}

/** Health guidance attached to each CPCB category. */
export interface CategoryMetadata {
  readonly category: CpcbCategory;
  readonly healthStatement: string;
  readonly maskGuidance: string;
}

const CATEGORY_TABLE: ReadonlyArray<CategoryMetadata & { readonly maxAqi: number }> = [
  {
    maxAqi: AQI_BAND.GOOD_MAX,
    category: "Good",
    healthStatement: "Minimal health impact. Safe for normal outdoor exercise and ventilation.",
    maskGuidance: "No mask needed for general outdoor activity.",
  },
  {
    maxAqi: AQI_BAND.SATISFACTORY_MAX,
    category: "Satisfactory",
    healthStatement: "Minor breathing discomfort only for unusually sensitive individuals.",
    maskGuidance: "Optional surgical/cloth mask only if sensitive or near heavy traffic.",
  },
  {
    maxAqi: AQI_BAND.MODERATE_MAX,
    category: "Moderate",
    healthStatement:
      "Breathing discomfort possible for people with asthma, heart disease, children, and older adults.",
    maskGuidance: "N95 recommended along congested roads and for sensitive groups.",
  },
  {
    maxAqi: AQI_BAND.POOR_MAX,
    category: "Poor",
    healthStatement:
      "Breathing discomfort to most people on prolonged exposure; shift strenuous workouts indoors.",
    maskGuidance: "Fitted N95 mask required outdoors (>200 AQI threshold).",
  },
  {
    maxAqi: AQI_BAND.VERY_POOR_MAX,
    category: "Very Poor",
    healthStatement:
      "Respiratory illness risk on prolonged exposure; keep children and seniors indoors.",
    maskGuidance: "Well-sealed N95/N99 respirator mandatory for any outdoor trip.",
  },
];

const SEVERE_METADATA: CategoryMetadata = {
  category: "Severe",
  healthStatement:
    "Health emergency: affects healthy people and seriously impacts those with existing conditions.",
  maskGuidance: "Avoid outdoor exposure; wear fit-tested N99 respirator if travel is unavoidable.",
};

/**
 * Maps a CPCB AQI (0–500) to its official category and health guidance.
 * @param aqi CPCB NAQI value.
 */
export function getCategoryMetadata(aqi: number): CategoryMetadata {
  const row = CATEGORY_TABLE.find((entry) => aqi <= entry.maxAqi);
  if (row === undefined) {
    return SEVERE_METADATA;
  }
  const { category, healthStatement, maskGuidance } = row;
  return { category, healthStatement, maskGuidance };
}

/** Result of combining all pollutant sub-indices into one NAQI. */
export interface NaqiResult {
  readonly cpcbAqi: number;
  readonly category: CpcbCategory;
  readonly dominantPollutant: string;
  readonly dominantPollutantId: PollutantId;
  readonly subIndices: PollutantSubIndex[];
  /** False when every pollutant reading was missing. */
  readonly dataAvailable: boolean;
}

function toCpcbUnits(id: PollutantId, raw: number): number {
  const clamped = Math.max(0, raw);
  return id === "carbon_monoxide"
    ? Number((clamped / MICROGRAMS_PER_MILLIGRAM).toFixed(3))
    : clamped;
}

/**
 * Computes the overall CPCB NAQI (maximum sub-index), the dominant pollutant and every
 * sub-index from Open-Meteo readings. Missing or non-finite pollutants are skipped.
 * @param readings Raw Open-Meteo readings (CO in µg/m³).
 */
export function computeCpcbNaqi(readings: PollutantReadings): NaqiResult {
  const subIndices: PollutantSubIndex[] = POLLUTANTS.flatMap(({ id, label, unit }) => {
    const raw = readings[id];
    if (raw === null || !Number.isFinite(raw)) {
      return [];
    }
    const value = toCpcbUnits(id, raw);
    return [
      {
        pollutant: id,
        label,
        unit,
        concentration: Number(value.toFixed(2)),
        subIndex: calculateSubIndex(id, value),
      },
    ];
  });

  const dominant = subIndices.reduce<PollutantSubIndex | undefined>(
    (best, item) => (best === undefined || item.subIndex > best.subIndex ? item : best),
    undefined,
  );

  if (dominant === undefined) {
    return {
      cpcbAqi: 0,
      category: "Good",
      dominantPollutant: "PM2.5",
      dominantPollutantId: "pm2_5",
      subIndices: [],
      dataAvailable: false,
    };
  }

  return {
    cpcbAqi: dominant.subIndex,
    category: getCategoryMetadata(dominant.subIndex).category,
    dominantPollutant: dominant.label,
    dominantPollutantId: dominant.pollutant,
    subIndices,
    dataAvailable: true,
  };
}
