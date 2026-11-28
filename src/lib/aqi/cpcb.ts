import type {
  CpcbCategory,
  DailyWindows,
  HourlyAqiPoint,
  PollutantId,
  PollutantReadings,
  PollutantSubIndex,
  TimeWindow,
} from "./types";

interface Breakpoint {
  bLo: number;
  bHi: number;
  iLo: number;
  iHi: number;
}

/**
 * Official Indian CPCB National Air Quality Index (NAQI) breakpoint table.
 * Units:
 * - pm2_5, pm10, nitrogen_dioxide, sulphur_dioxide, ozone: ug/m3
 * - carbon_monoxide: mg/m3
 */
const CPCB_BREAKPOINTS: Record<PollutantId, readonly Breakpoint[]> = {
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
    { bLo: 0, bHi: 1.0, iLo: 0, iHi: 50 },
    { bLo: 1.0, bHi: 2.0, iLo: 51, iHi: 100 },
    { bLo: 2.0, bHi: 10.0, iLo: 101, iHi: 200 },
    { bLo: 10.0, bHi: 17.0, iLo: 201, iHi: 300 },
    { bLo: 17.0, bHi: 34.0, iLo: 301, iHi: 400 },
    { bLo: 34.0, bHi: 51.0, iLo: 401, iHi: 500 },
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

const POLLUTANT_LABELS: Record<PollutantId, { label: string; unit: string }> = {
  pm2_5: { label: "PM2.5", unit: "µg/m³" },
  pm10: { label: "PM10", unit: "µg/m³" },
  nitrogen_dioxide: { label: "NO₂", unit: "µg/m³" },
  sulphur_dioxide: { label: "SO₂", unit: "µg/m³" },
  carbon_monoxide: { label: "CO", unit: "mg/m³" },
  ozone: { label: "O₃", unit: "µg/m³" },
};

/**
 * Computes the Indian CPCB NAQI sub-index (0-500) for a single pollutant concentration.
 * Concentration must be in CPCB standard units (mg/m³ for CO, µg/m³ for all others).
 */
export function calculateSubIndex(pollutant: PollutantId, concentration: number): number {
  if (!Number.isFinite(concentration) || concentration <= 0) {
    return 0;
  }

  const table = CPCB_BREAKPOINTS[pollutant];
  for (const bp of table) {
    if (concentration <= bp.bHi) {
      const value = ((bp.iHi - bp.iLo) / (bp.bHi - bp.bLo)) * (concentration - bp.bLo) + bp.iLo;
      return Math.min(500, Math.max(0, Math.round(value)));
    }
  }

  return 500;
}

/**
 * Maps a numeric Indian CPCB AQI (0-500) to its official category and accessibility metadata.
 */
export function getCpcbCategoryMetadata(aqi: number): {
  category: CpcbCategory;
  badgeClasses: string;
  accentHex: string;
  healthStatement: string;
  maskGuidance: string;
} {
  if (aqi <= 50) {
    return {
      category: "Good",
      badgeClasses: "bg-emerald-50 text-emerald-900 border-emerald-300",
      accentHex: "#047857",
      healthStatement: "Minimal health impact. Safe for normal outdoor exercise and ventilation.",
      maskGuidance: "No mask needed for general outdoor activity.",
    };
  }
  if (aqi <= 100) {
    return {
      category: "Satisfactory",
      badgeClasses: "bg-lime-50 text-lime-900 border-lime-300",
      accentHex: "#4d7c0f",
      healthStatement: "Minor breathing discomfort only for unusually sensitive individuals.",
      maskGuidance: "Optional surgical/cloth mask only if sensitive or near heavy traffic.",
    };
  }
  if (aqi <= 200) {
    return {
      category: "Moderate",
      badgeClasses: "bg-amber-50 text-amber-900 border-amber-300",
      accentHex: "#b45309",
      healthStatement:
        "Breathing discomfort possible for people with asthma, heart disease, children, and older adults.",
      maskGuidance: "N95 recommended along congested roads and for sensitive groups.",
    };
  }
  if (aqi <= 300) {
    return {
      category: "Poor",
      badgeClasses: "bg-orange-50 text-orange-950 border-orange-300",
      accentHex: "#c2410c",
      healthStatement:
        "Breathing discomfort to most people on prolonged exposure; shift strenuous workouts indoors.",
      maskGuidance: "Fitted N95 mask required outdoors (>200 AQI threshold).",
    };
  }
  if (aqi <= 400) {
    return {
      category: "Very Poor",
      badgeClasses: "bg-rose-50 text-rose-950 border-rose-300",
      accentHex: "#be123c",
      healthStatement:
        "Respiratory illness risk on prolonged exposure; keep children and seniors indoors.",
      maskGuidance: "Well-sealed N95/N99 respirator mandatory for any outdoor trip.",
    };
  }
  return {
    category: "Severe",
    badgeClasses: "bg-red-100 text-red-950 border-red-400",
    accentHex: "#991b1b",
    healthStatement:
      "Health emergency: affects healthy people and seriously impacts those with existing conditions.",
    maskGuidance:
      "Avoid outdoor exposure; wear fit-tested N99 respirator if travel is unavoidable.",
  };
}

/**
 * Computes the overall Indian CPCB NAQI, dominant pollutant, and per-pollutant sub-indices
 * from Open-Meteo pollutant readings (where CO is provided in µg/m³ and converted to mg/m³).
 */
export function computeCpcbNaqi(readings: PollutantReadings): {
  cpcbAqi: number;
  category: CpcbCategory;
  dominantPollutant: string;
  dominantPollutantId: PollutantId;
  subIndices: PollutantSubIndex[];
} {
  const normalizedPairs: Array<{ id: PollutantId; value: number }> = [];

  if (readings.pm2_5 !== null && Number.isFinite(readings.pm2_5)) {
    normalizedPairs.push({ id: "pm2_5", value: Math.max(0, readings.pm2_5) });
  }
  if (readings.pm10 !== null && Number.isFinite(readings.pm10)) {
    normalizedPairs.push({ id: "pm10", value: Math.max(0, readings.pm10) });
  }
  if (readings.nitrogen_dioxide !== null && Number.isFinite(readings.nitrogen_dioxide)) {
    normalizedPairs.push({ id: "nitrogen_dioxide", value: Math.max(0, readings.nitrogen_dioxide) });
  }
  if (readings.sulphur_dioxide !== null && Number.isFinite(readings.sulphur_dioxide)) {
    normalizedPairs.push({ id: "sulphur_dioxide", value: Math.max(0, readings.sulphur_dioxide) });
  }
  if (readings.carbon_monoxide !== null && Number.isFinite(readings.carbon_monoxide)) {
    // Open-Meteo returns CO in µg/m³; CPCB formula uses mg/m³.
    normalizedPairs.push({
      id: "carbon_monoxide",
      value: Math.max(0, Number((readings.carbon_monoxide / 1000).toFixed(3))),
    });
  }
  if (readings.ozone !== null && Number.isFinite(readings.ozone)) {
    normalizedPairs.push({ id: "ozone", value: Math.max(0, readings.ozone) });
  }

  const subIndices: PollutantSubIndex[] = normalizedPairs.map(({ id, value }) => ({
    pollutant: id,
    label: POLLUTANT_LABELS[id].label,
    concentration: Number(value.toFixed(2)),
    unit: POLLUTANT_LABELS[id].unit,
    subIndex: calculateSubIndex(id, value),
  }));

  if (subIndices.length === 0) {
    return {
      cpcbAqi: 0,
      category: "Good",
      dominantPollutant: "PM2.5",
      dominantPollutantId: "pm2_5",
      subIndices: [],
    };
  }

  let dominant = subIndices[0]!;
  for (const item of subIndices) {
    if (item.subIndex > dominant.subIndex) {
      dominant = item;
    }
  }

  const { category } = getCpcbCategoryMetadata(dominant.subIndex);

  return {
    cpcbAqi: dominant.subIndex,
    category,
    dominantPollutant: dominant.label,
    dominantPollutantId: dominant.pollutant,
    subIndices,
  };
}

/**
 * Formats an ISO timestamp or Date in Indian Standard Time (Asia/Kolkata).
 */
export function formatIstTimestamp(date: Date = new Date()): string {
  const formatted = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);

  return `${formatted} IST`;
}

/**
 * Extracts IST hour (0-23) and readable hour label ("02 PM") from an ISO timestamp.
 */
export function getIstHourInfo(isoString: string): { hourIst: number; hourLabelIst: string } {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return { hourIst: 12, hourLabelIst: "12 PM" };
  }
  const hourPart = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    hour12: false,
  }).format(parsed);
  const hourIst = Number.parseInt(hourPart, 10) % 24;

  const hourLabelIst = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    hour12: true,
  })
    .format(parsed)
    .toUpperCase();

  return { hourIst, hourLabelIst };
}

/**
 * Analyzes 24-hour hourly AQI points to determine safest outdoor, safe ventilation, and peak smog windows.
 */
export function analyzeHourlyWindows(hourly: HourlyAqiPoint[]): DailyWindows {
  if (hourly.length < 3) {
    const fallbackAqi = hourly[0]?.cpcbAqi ?? 100;
    const fallbackPm = hourly[0]?.pm2_5 ?? 50;
    const defaultWindow: TimeWindow = {
      startLabel: "02 PM",
      endLabel: "04 PM",
      avgAqi: fallbackAqi,
      avgPm25: fallbackPm,
      reason: "Mid-afternoon thermal mixing typically disperses ground-level winter smog.",
    };
    return {
      safestOutdoorWindow: defaultWindow,
      safeVentilationWindow: defaultWindow,
      peakSmogWindow: {
        startLabel: "06 AM",
        endLabel: "09 AM",
        avgAqi: fallbackAqi,
        avgPm25: fallbackPm,
        reason: "Morning thermal inversion traps vehicle and biomass emissions close to ground.",
      },
      crossVentilationAdvised: fallbackPm < 90,
    };
  }

  let bestVentStart = 0;
  let bestVentAvgPm = Number.POSITIVE_INFINITY;
  let bestVentAvgAqi = Number.POSITIVE_INFINITY;

  let bestOutdoorStart = 0;
  let bestOutdoorAvgPm = Number.POSITIVE_INFINITY;
  let bestOutdoorAvgAqi = Number.POSITIVE_INFINITY;
  let foundDaylightOutdoor = false;

  for (let i = 0; i <= hourly.length - 2; i += 1) {
    const p1 = hourly[i]!;
    const p2 = hourly[i + 1]!;
    const avgPm = (p1.pm2_5 + p2.pm2_5) / 2;
    const avgAqi = (p1.cpcbAqi + p2.cpcbAqi) / 2;

    if (avgPm < bestVentAvgPm) {
      bestVentAvgPm = avgPm;
      bestVentAvgAqi = avgAqi;
      bestVentStart = i;
    }

    const isWakingDaylight = p1.hourIst >= 6 && p1.hourIst <= 20;
    if (isWakingDaylight && avgPm < bestOutdoorAvgPm) {
      bestOutdoorAvgPm = avgPm;
      bestOutdoorAvgAqi = avgAqi;
      bestOutdoorStart = i;
      foundDaylightOutdoor = true;
    }
  }

  if (!foundDaylightOutdoor) {
    bestOutdoorStart = bestVentStart;
    bestOutdoorAvgPm = bestVentAvgPm;
    bestOutdoorAvgAqi = bestVentAvgAqi;
  }

  let peakStart = 0;
  let peakAvgPm = Number.NEGATIVE_INFINITY;
  let peakAvgAqi = Number.NEGATIVE_INFINITY;

  for (let i = 0; i <= hourly.length - 3; i += 1) {
    const p1 = hourly[i]!;
    const p2 = hourly[i + 1]!;
    const p3 = hourly[i + 2]!;
    const avgPm = (p1.pm2_5 + p2.pm2_5 + p3.pm2_5) / 3;
    const avgAqi = (p1.cpcbAqi + p2.cpcbAqi + p3.cpcbAqi) / 3;

    if (avgPm > peakAvgPm) {
      peakAvgPm = avgPm;
      peakAvgAqi = avgAqi;
      peakStart = i;
    }
  }

  const ventStartPoint = hourly[bestVentStart]!;
  const ventEndPoint = hourly[Math.min(hourly.length - 1, bestVentStart + 2)]!;
  const outStartPoint = hourly[bestOutdoorStart]!;
  const outEndPoint = hourly[Math.min(hourly.length - 1, bestOutdoorStart + 2)]!;
  const peakStartPoint = hourly[peakStart]!;
  const peakEndPoint = hourly[Math.min(hourly.length - 1, peakStart + 3)]!;

  const crossVentilationAdvised = bestVentAvgPm < 90;

  return {
    safestOutdoorWindow: {
      startLabel: outStartPoint.hourLabelIst,
      endLabel: outEndPoint.hourLabelIst,
      avgAqi: Math.round(bestOutdoorAvgAqi),
      avgPm25: Number(bestOutdoorAvgPm.toFixed(1)),
      reason:
        "Lowest daytime PM2.5 concentration in the 24-hour forecast due to boundary-layer mixing.",
    },
    safeVentilationWindow: {
      startLabel: ventStartPoint.hourLabelIst,
      endLabel: ventEndPoint.hourLabelIst,
      avgAqi: Math.round(bestVentAvgAqi),
      avgPm25: Number(bestVentAvgPm.toFixed(1)),
      reason: crossVentilationAdvised
        ? "Outdoor PM2.5 drops enough for 20-30 min cross-ventilation to flush indoor CO2."
        : "Lowest PM2.5 trough of the day; limit window opening to a brief 10-minute CO2 purge if running filtration.",
    },
    peakSmogWindow: {
      startLabel: peakStartPoint.hourLabelIst,
      endLabel: peakEndPoint.hourLabelIst,
      avgAqi: Math.round(peakAvgAqi),
      avgPm25: Number(peakAvgPm.toFixed(1)),
      reason:
        "Peak accumulation window from low wind speed, inversion trapping, and traffic/heating surges.",
    },
    crossVentilationAdvised,
  };
}
