import { ADVICE_THRESHOLDS, AQI_BAND } from "@/lib/constants";
import type { AqiSnapshot, CommuteMode, PurifierStatus, UserProfile } from "./types";

/** Daily inhaled-PM2.5 comparison between a baseline day and a VayuGuide-optimised day. */
export interface HealthImpactMetrics {
  baselineInhaledPm25UgDay: number;
  optimizedInhaledPm25UgDay: number;
  dailyPm25ReductionUg: number;
  exposureReductionPercent: number;
  maskFiltrationFactor: number;
}

/** Weekly emissions avoided by the recommended commute/errand swap. */
export interface EmissionImpactMetrics {
  weeklyCo2AvoidedKg: number;
  weeklyTailpipePm25AvoidedG: number;
  recommendedSwapLabel: string;
}

/** Full, explainable impact result including human-readable assumptions. */
export interface ImpactBreakdownResult {
  health: HealthImpactMetrics;
  emissions: EmissionImpactMetrics;
  assumptions: string[];
}

/** India urban fleet averages (g CO₂ per passenger-km). */
const COMMUTE_CO2_G_PER_KM: Readonly<Record<CommuteMode, number>> = {
  car: 170,
  auto_cab: 115,
  two_wheeler: 55,
  transit: 28,
  walk_cycle: 0,
  wfh: 0,
};

/** Tailpipe PM2.5 (g per km). */
const COMMUTE_PM25_G_PER_KM: Readonly<Record<CommuteMode, number>> = {
  car: 0.045,
  auto_cab: 0.03,
  two_wheeler: 0.025,
  transit: 0.006,
  walk_cycle: 0,
  wfh: 0,
};

/** Indoor/outdoor PM2.5 infiltration ratio before and after VayuGuide steps. */
const INFILTRATION: Readonly<Record<PurifierStatus, { baseline: number; optimized: number }>> = {
  hepa: { baseline: 0.38, optimized: 0.2 },
  diy: { baseline: 0.54, optimized: 0.32 },
  none: { baseline: 0.68, optimized: 0.44 },
};

const HOURS_PER_DAY = 24;
const BREATHING_M3_PER_DAY = { default: 16, active: 18 } as const;
const OUTDOOR_HOURS = { default: 2, active: 2.5, wfh: 1, outdoorWorker: 8 } as const;
const SENSITIVE_WEIGHT = 1.15;
const MIN_AMBIENT_PM25 = 5;
const FALLBACK_AMBIENT_PM25 = 45;
const SAFEST_TO_AMBIENT_RATIO = 0.78;
const PEAK_TO_AMBIENT_RATIO = 1.25;
const MAX_REPORTED_REDUCTION_PERCENT = 95;
/** Emission factors are calibrated for urban commutes; longer daily distances are capped here. */
const EMISSION_MODEL_MAX_DISTANCE_KM = 120;
const TRANSIT_SWAP_DAYS_PER_WEEK = 3;
const ERRAND_KM_PER_WEEK = { transit: 4, zeroTailpipe: 6 } as const;
/** Share of a transit rider's km assumed replaced by walking feeder trips (5 days). */
const TRANSIT_FEEDER_SHARE = 0.2;
const WORK_DAYS_PER_WEEK = 5;
const GRAMS_PER_KG = 1000;
const MASK_THRESHOLD = {
  light: AQI_BAND.SATISFACTORY_MAX,
  n95: ADVICE_THRESHOLDS.N95_GENERAL_AQI,
  n99: AQI_BAND.POOR_MAX,
} as const;

/**
 * Respirator filtration efficiency assumed for the AQI: N99 above 300, N95 above 150,
 * cloth/surgical above 100, otherwise 10 % (loose cloth). Household sensitivity is handled by the
 * exposure weighting, not here.
 * @param cpcbAqi Current CPCB AQI.
 */
export function maskFiltrationFor(cpcbAqi: number): number {
  if (cpcbAqi > MASK_THRESHOLD.n99) return 0.9;
  if (cpcbAqi > MASK_THRESHOLD.n95) return 0.85;
  if (cpcbAqi > MASK_THRESHOLD.light) return 0.5;
  return 0.1;
}

function breathingVolume(profile: UserProfile): number {
  return profile.persona === "student" || profile.persona === "outdoor_worker"
    ? BREATHING_M3_PER_DAY.active
    : BREATHING_M3_PER_DAY.default;
}

function outdoorHours(profile: UserProfile): number {
  if (profile.persona === "outdoor_worker") return OUTDOOR_HOURS.outdoorWorker;
  if (profile.persona === "student") return OUTDOOR_HOURS.active;
  if (profile.commuteMode === "wfh") return OUTDOOR_HOURS.wfh;
  return OUTDOOR_HOURS.default;
}

function round1(value: number): number {
  return Number(value.toFixed(1));
}

function round2(value: number): number {
  return Number(value.toFixed(2));
}

function emissionsFor(profile: UserProfile): EmissionImpactMetrics {
  const distanceKm = Math.max(0, Math.min(EMISSION_MODEL_MAX_DISTANCE_KM, profile.dailyDistanceKm));
  const mode = profile.commuteMode;
  const co2PerKm = COMMUTE_CO2_G_PER_KM[mode];
  const pmPerKm = COMMUTE_PM25_G_PER_KM[mode];
  const savedCo2PerKm = Math.max(0, co2PerKm - COMMUTE_CO2_G_PER_KM.transit);
  const savedPmPerKm = Math.max(0, pmPerKm - COMMUTE_PM25_G_PER_KM.transit);
  const swapDays = TRANSIT_SWAP_DAYS_PER_WEEK;

  if (mode === "car" || mode === "auto_cab") {
    // 3 days/week moved to transit plus one trip-chained day avoided entirely.
    return {
      weeklyCo2AvoidedKg: round1(
        (distanceKm * savedCo2PerKm * swapDays + distanceKm * co2PerKm) / GRAMS_PER_KG,
      ),
      weeklyTailpipePm25AvoidedG: round2(
        distanceKm * savedPmPerKm * swapDays + distanceKm * pmPerKm,
      ),
      recommendedSwapLabel:
        mode === "car"
          ? "Swap 3 days/week to Metro/Bus + 1 trip-chained WFH day"
          : "Swap 3 cab rides/week to Metro/Electric Bus + shared errands",
    };
  }
  if (mode === "two_wheeler") {
    return {
      weeklyCo2AvoidedKg: round1((distanceKm * savedCo2PerKm * swapDays) / GRAMS_PER_KG),
      weeklyTailpipePm25AvoidedG: round2(distanceKm * savedPmPerKm * swapDays),
      recommendedSwapLabel:
        "Shift 3 two-wheeler trips/week to Metro/Bus (reduces direct exhaust inhalation too)",
    };
  }
  if (mode === "transit") {
    const errandKm = ERRAND_KM_PER_WEEK.transit;
    return {
      weeklyCo2AvoidedKg: round1(
        (errandKm * COMMUTE_CO2_G_PER_KM.auto_cab +
          distanceKm * TRANSIT_FEEDER_SHARE * COMMUTE_CO2_G_PER_KM.transit * WORK_DAYS_PER_WEEK) /
          GRAMS_PER_KG,
      ),
      weeklyTailpipePm25AvoidedG: round2(errandKm * COMMUTE_PM25_G_PER_KM.auto_cab),
      recommendedSwapLabel: "Maintain Metro/Bus commute + batch local errands into 1 walking loop",
    };
  }
  const errandKm = ERRAND_KM_PER_WEEK.zeroTailpipe;
  return {
    weeklyCo2AvoidedKg: round1((errandKm * COMMUTE_CO2_G_PER_KM.auto_cab) / GRAMS_PER_KG),
    weeklyTailpipePm25AvoidedG: round2(errandKm * COMMUTE_PM25_G_PER_KM.auto_cab),
    recommendedSwapLabel:
      "Maintain zero-tailpipe routine + consolidate household deliveries/errands",
  };
}

const PURIFIER_STEP_LABEL: Readonly<Record<PurifierStatus, string>> = {
  hepa: "HEPA CADR runtime",
  diy: "DIY box fan / exhaust purge",
  none: "closed-peak sealing",
};

/** Ambient, safest-window and peak PM2.5 (µg/m³), with ratios filling gaps in the forecast. */
function exposureLevels(aqi: AqiSnapshot): {
  ambientPm25: number;
  safestPm25: number;
  peakPm25: number;
} {
  const ambientPm25 = Math.max(MIN_AMBIENT_PM25, aqi.readings.pm2_5 ?? FALLBACK_AMBIENT_PM25);
  const safestPm25 = Math.max(
    MIN_AMBIENT_PM25,
    aqi.windows.safestOutdoorWindow.avgPm25 || ambientPm25 * SAFEST_TO_AMBIENT_RATIO,
  );
  const peakPm25 = Math.max(
    ambientPm25,
    aqi.windows.peakSmogWindow.avgPm25 || ambientPm25 * PEAK_TO_AMBIENT_RATIO,
  );
  return { ambientPm25, safestPm25, peakPm25 };
}

/**
 * Computes transparent, deterministic daily inhaled-PM2.5 reduction and weekly CO₂ /
 * tailpipe-PM2.5 savings for a live AQI snapshot and household profile.
 * Every coefficient is listed in `assumptions` so the UI can show its working.
 * @param aqi Live AQI snapshot including forecast windows.
 * @param profile Household and commute profile.
 */
export function calculateDirectImpact(
  aqi: AqiSnapshot,
  profile: UserProfile,
): ImpactBreakdownResult {
  const { ambientPm25, safestPm25, peakPm25 } = exposureLevels(aqi);

  const dailyBreathingM3 = breathingVolume(profile);
  const hoursOutdoor = outdoorHours(profile);
  const hoursIndoor = HOURS_PER_DAY - hoursOutdoor;
  const weight = profile.sensitivity === "none" ? 1 : SENSITIVE_WEIGHT;
  const infiltration = INFILTRATION[profile.purifierStatus];
  const maskFiltrationFactor = maskFiltrationFor(aqi.cpcbAqi);

  const indoorShare = (hoursIndoor / HOURS_PER_DAY) * dailyBreathingM3 * ambientPm25;
  const outdoorShare = (hoursOutdoor / HOURS_PER_DAY) * dailyBreathingM3;
  const baselineOutdoorPm = (ambientPm25 + peakPm25) / 2;
  const optimizedOutdoorPm = safestPm25 * (1 - maskFiltrationFactor);

  const baselineInhaled =
    (indoorShare * infiltration.baseline + outdoorShare * baselineOutdoorPm) * weight;
  const optimizedInhaled =
    (indoorShare * infiltration.optimized + outdoorShare * optimizedOutdoorPm) * weight;

  const baselineRounded = Math.max(1, Math.round(baselineInhaled));
  const optimizedRounded = Math.max(1, Math.min(baselineRounded, Math.round(optimizedInhaled)));
  const reductionUg = baselineRounded - optimizedRounded;
  const reductionPct = Math.min(
    MAX_REPORTED_REDUCTION_PERCENT,
    Math.round((reductionUg / baselineRounded) * 100),
  );

  return {
    health: {
      baselineInhaledPm25UgDay: baselineRounded,
      optimizedInhaledPm25UgDay: optimizedRounded,
      dailyPm25ReductionUg: reductionUg,
      exposureReductionPercent: reductionPct,
      maskFiltrationFactor,
    },
    emissions: emissionsFor(profile),
    assumptions: [
      `Breathing volume modeled at ${dailyBreathingM3} m³/day (${hoursOutdoor}h outdoor + ${hoursIndoor}h indoor) with ${weight === 1 ? "standard" : "1.15x sensitive-group"} weighting.`,
      `Indoor-to-outdoor PM2.5 infiltration factor: ${(infiltration.baseline * 100).toFixed(0)}% baseline vs. ${(infiltration.optimized * 100).toFixed(0)}% after draft sealing, wet-mopping, and ${PURIFIER_STEP_LABEL[profile.purifierStatus]}.`,
      `Outdoor exposure uses live forecast safest window (${safestPm25.toFixed(1)} µg/m³) vs. peak/ambient average (${baselineOutdoorPm.toFixed(1)} µg/m³) and ${(maskFiltrationFactor * 100).toFixed(0)}% respirator filtration when fitted.`,
      "Emission factors (India urban fleet averages): Petrol/Diesel Car 170 g CO₂/km & 0.045 g PM2.5/km; Auto/Cab 115 g CO₂/km; Two-Wheeler 55 g CO₂/km; Metro/Bus 28 g CO₂/km.",
    ],
  };
}
