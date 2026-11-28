import type { AqiSnapshot, CommuteMode, UserProfile } from "@/lib/aqi/types";

export interface HealthImpactMetrics {
  baselineInhaledPm25UgDay: number;
  optimizedInhaledPm25UgDay: number;
  dailyPm25ReductionUg: number;
  exposureReductionPercent: number;
  maskFiltrationFactor: number;
}

export interface EmissionImpactMetrics {
  weeklyCo2AvoidedKg: number;
  weeklyTailpipePm25AvoidedG: number;
  recommendedSwapLabel: string;
}

export interface ImpactBreakdownResult {
  health: HealthImpactMetrics;
  emissions: EmissionImpactMetrics;
  assumptions: string[];
}

const COMMUTE_CO2_G_PER_KM: Record<CommuteMode, number> = {
  car: 170,
  auto_cab: 115,
  two_wheeler: 55,
  transit: 28,
  walk_cycle: 0,
  wfh: 0,
};

const COMMUTE_PM25_G_PER_KM: Record<CommuteMode, number> = {
  car: 0.045,
  auto_cab: 0.03,
  two_wheeler: 0.025,
  transit: 0.006,
  walk_cycle: 0,
  wfh: 0,
};

/**
 * Computes transparent, deterministic daily inhaled PM2.5 health exposure reduction
 * and weekly CO2 / tailpipe PM2.5 emission savings for a live AQI snapshot and user profile.
 */
export function calculateDirectImpact(
  aqi: AqiSnapshot,
  profile: UserProfile,
): ImpactBreakdownResult {
  const ambientPm25 = Math.max(5, aqi.readings.pm2_5 ?? 45);
  const safestPm25 = Math.max(5, aqi.windows.safestOutdoorWindow.avgPm25 || ambientPm25 * 0.78);
  const peakPm25 = Math.max(ambientPm25, aqi.windows.peakSmogWindow.avgPm25 || ambientPm25 * 1.25);

  // Typical adult/household weighted daily breathing volume: 16 m³/day (0.67 m³/hr).
  const dailyBreathingM3 = profile.persona === "student" ? 18 : 16;
  const outdoorHours =
    profile.persona === "student" ? 2.5 : profile.commuteMode === "wfh" ? 1.0 : 2.0;
  const indoorHours = 24 - outdoorHours;

  const sensitivityMultiplier = profile.sensitivity === "none" ? 1.0 : 1.15;

  // Baseline indoor infiltration without active intervention: 0.68 unsealed, 0.55 DIY, 0.35 HEPA.
  const baselineIndoorFactor =
    profile.purifierStatus === "hepa" ? 0.38 : profile.purifierStatus === "diy" ? 0.54 : 0.68;

  // Optimized indoor infiltration following sealed peak windows + wet-mopping + purifier/DIY box.
  const optimizedIndoorFactor =
    profile.purifierStatus === "hepa" ? 0.2 : profile.purifierStatus === "diy" ? 0.32 : 0.44;

  // Mask efficiency when AQI > 150 (N95) or > 300 (N95/N99).
  const maskFiltrationFactor =
    aqi.cpcbAqi > 300 ? 0.9 : aqi.cpcbAqi > 150 ? 0.85 : aqi.cpcbAqi > 100 ? 0.5 : 0.1;

  // Baseline assumes outdoor activity happens near peak/average ambient hours unmasked.
  const baselineOutdoorPm = (ambientPm25 + peakPm25) / 2;
  const baselineInhaled =
    ((indoorHours / 24) * dailyBreathingM3 * ambientPm25 * baselineIndoorFactor +
      (outdoorHours / 24) * dailyBreathingM3 * baselineOutdoorPm) *
    sensitivityMultiplier;

  // Optimized shifts outdoor activity to safest window and applies N95/N99 filtration.
  const optimizedOutdoorPm = safestPm25 * (1 - maskFiltrationFactor);
  const optimizedInhaled =
    ((indoorHours / 24) * dailyBreathingM3 * ambientPm25 * optimizedIndoorFactor +
      (outdoorHours / 24) * dailyBreathingM3 * optimizedOutdoorPm) *
    sensitivityMultiplier;

  const baselineRounded = Math.max(1, Math.round(baselineInhaled));
  const optimizedRounded = Math.max(1, Math.min(baselineRounded, Math.round(optimizedInhaled)));
  const reductionUg = Math.max(0, baselineRounded - optimizedRounded);
  const reductionPct =
    baselineRounded > 0 ? Math.min(95, Math.round((reductionUg / baselineRounded) * 100)) : 0;

  // Emission calculations over a 5-day work/routine week
  const distanceKm = Math.max(0, Math.min(120, profile.dailyDistanceKm));
  const currentCo2PerKm = COMMUTE_CO2_G_PER_KM[profile.commuteMode];
  const currentPmPerKm = COMMUTE_PM25_G_PER_KM[profile.commuteMode];

  let weeklyCo2AvoidedKg = 0;
  let weeklyTailpipePm25AvoidedG = 0;
  let recommendedSwapLabel = "Shift 3 trips/week to Metro/Bus + chain errands";

  if (profile.commuteMode === "car" || profile.commuteMode === "auto_cab") {
    // Shifting 3 days/week to Metro/Bus + 1 WFH/errand consolidation day
    const savedCo2PerKm = Math.max(0, currentCo2PerKm - COMMUTE_CO2_G_PER_KM.transit);
    const savedPmPerKm = Math.max(0, currentPmPerKm - COMMUTE_PM25_G_PER_KM.transit);
    weeklyCo2AvoidedKg = Number(
      ((distanceKm * savedCo2PerKm * 3 + distanceKm * currentCo2PerKm) / 1000).toFixed(1),
    );
    weeklyTailpipePm25AvoidedG = Number(
      (distanceKm * savedPmPerKm * 3 + distanceKm * currentPmPerKm).toFixed(2),
    );
    recommendedSwapLabel =
      profile.commuteMode === "car"
        ? "Swap 3 days/week to Metro/Bus + 1 trip-chained WFH day"
        : "Swap 3 cab rides/week to Metro/Electric Bus + shared errands";
  } else if (profile.commuteMode === "two_wheeler") {
    const savedCo2PerKm = Math.max(0, currentCo2PerKm - COMMUTE_CO2_G_PER_KM.transit);
    const savedPmPerKm = Math.max(0, currentPmPerKm - COMMUTE_PM25_G_PER_KM.transit);
    weeklyCo2AvoidedKg = Number(((distanceKm * savedCo2PerKm * 3) / 1000).toFixed(1));
    weeklyTailpipePm25AvoidedG = Number((distanceKm * savedPmPerKm * 3).toFixed(2));
    recommendedSwapLabel =
      "Shift 3 two-wheeler trips/week to Metro/Bus (reduces direct exhaust inhalation too)";
  } else if (profile.commuteMode === "transit") {
    // Errand consolidation (~4 km avoided local auto trip/week)
    weeklyCo2AvoidedKg = Number(
      ((4 * COMMUTE_CO2_G_PER_KM.auto_cab + distanceKm * 0.2 * 28 * 5) / 1000).toFixed(1),
    );
    weeklyTailpipePm25AvoidedG = Number((4 * COMMUTE_PM25_G_PER_KM.auto_cab).toFixed(2));
    recommendedSwapLabel = "Maintain Metro/Bus commute + batch local errands into 1 walking loop";
  } else {
    // Walk/Cycle or WFH: avoiding 2 weekly short auto errands (~6 km total)
    weeklyCo2AvoidedKg = Number(((6 * COMMUTE_CO2_G_PER_KM.auto_cab) / 1000).toFixed(1));
    weeklyTailpipePm25AvoidedG = Number((6 * COMMUTE_PM25_G_PER_KM.auto_cab).toFixed(2));
    recommendedSwapLabel =
      "Maintain zero-tailpipe routine + consolidate household deliveries/errands";
  }

  return {
    health: {
      baselineInhaledPm25UgDay: baselineRounded,
      optimizedInhaledPm25UgDay: optimizedRounded,
      dailyPm25ReductionUg: reductionUg,
      exposureReductionPercent: reductionPct,
      maskFiltrationFactor,
    },
    emissions: {
      weeklyCo2AvoidedKg,
      weeklyTailpipePm25AvoidedG,
      recommendedSwapLabel,
    },
    assumptions: [
      `Breathing volume modeled at ${dailyBreathingM3} m³/day (${outdoorHours}h outdoor + ${indoorHours}h indoor) with ${sensitivityMultiplier === 1 ? "standard" : "1.15x sensitive-group"} weighting.`,
      `Indoor-to-outdoor PM2.5 infiltration factor: ${(baselineIndoorFactor * 100).toFixed(0)}% baseline vs. ${(optimizedIndoorFactor * 100).toFixed(0)}% after draft sealing, wet-mopping, and ${profile.purifierStatus === "hepa" ? "HEPA CADR runtime" : profile.purifierStatus === "diy" ? "DIY box fan / exhaust purge" : "closed-peak sealing"}.`,
      `Outdoor exposure uses live forecast safest window (${safestPm25.toFixed(1)} µg/m³) vs. peak/ambient average (${baselineOutdoorPm.toFixed(1)} µg/m³) and ${(maskFiltrationFactor * 100).toFixed(0)}% respirator filtration when fitted.`,
      "Emission factors (India urban fleet averages): Petrol/Diesel Car 170 g CO₂/km & 0.045 g PM2.5/km; Auto/Cab 115 g CO₂/km; Two-Wheeler 55 g CO₂/km; Metro/Bus 28 g CO₂/km.",
    ],
  };
}
