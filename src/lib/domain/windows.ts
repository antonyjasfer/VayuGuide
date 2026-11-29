import { FORECAST } from "@/lib/constants";
import { formatHourLabel } from "./time";
import type { DailyWindows, HourlyAqiPoint, TimeWindow } from "./types";

interface WindowStats {
  readonly start: number;
  readonly avgPm: number;
  readonly avgAqi: number;
}

const REASONS = {
  outdoor:
    "Lowest daytime PM2.5 concentration in the 24-hour forecast due to boundary-layer mixing.",
  ventilate: "Outdoor PM2.5 drops enough for 20-30 min cross-ventilation to flush indoor CO2.",
  purgeOnly:
    "Lowest PM2.5 trough of the day; limit window opening to a brief 10-minute CO2 purge if running filtration.",
  peak: "Peak accumulation window from low wind speed, inversion trapping, and traffic/heating surges.",
  defaultOutdoor: "Mid-afternoon thermal mixing typically disperses ground-level winter smog.",
  defaultPeak: "Morning thermal inversion traps vehicle and biomass emissions close to ground.",
} as const;

const DEFAULT_AQI = 100;
const DEFAULT_PM25 = 50;
const DEFAULT_HOUR = 12;
const HOURS_PER_DAY = 24;

function averageSpan(points: readonly HourlyAqiPoint[], start: number, span: number): WindowStats {
  const slice = points.slice(start, start + span);
  const count = Math.max(1, slice.length);
  return {
    start,
    avgPm: slice.reduce((sum, p) => sum + p.pm2_5, 0) / count,
    avgAqi: slice.reduce((sum, p) => sum + p.cpcbAqi, 0) / count,
  };
}

function allSpans(points: readonly HourlyAqiPoint[], span: number): WindowStats[] {
  const spans: WindowStats[] = [];
  for (let start = 0; start + span <= points.length; start += 1) {
    // A data gap would read as PM2.5 0 and masquerade as the cleanest hour.
    const hasGap = points.slice(start, start + span).some((p) => p.dataAvailable === false);
    if (!hasGap) spans.push(averageSpan(points, start, span));
  }
  return spans;
}

function pickBy(
  spans: readonly WindowStats[],
  better: (candidate: WindowStats, best: WindowStats) => boolean,
): WindowStats | undefined {
  return spans.reduce<WindowStats | undefined>(
    (best, candidate) => (best === undefined || better(candidate, best) ? candidate : best),
    undefined,
  );
}

function toTimeWindow(
  points: readonly HourlyAqiPoint[],
  stats: WindowStats,
  endOffset: number,
  reason: string,
): TimeWindow {
  const startHourIst = points[stats.start]?.hourIst ?? DEFAULT_HOUR;
  // Window [start, start + span): the end is the hour after the last averaged hour, even
  // when that hour lies beyond the forecast.
  const endHourIst = (startHourIst + endOffset) % HOURS_PER_DAY;
  return {
    startLabel: formatHourLabel(startHourIst),
    endLabel: formatHourLabel(endHourIst),
    startHourIst,
    endHourIst,
    avgAqi: Math.round(stats.avgAqi),
    avgPm25: Number(stats.avgPm.toFixed(1)),
    reason,
  };
}

function defaultWindows(points: readonly HourlyAqiPoint[]): DailyWindows {
  const avgAqi = points[0]?.cpcbAqi ?? DEFAULT_AQI;
  const avgPm25 = points[0]?.pm2_5 ?? DEFAULT_PM25;
  const afternoon: TimeWindow = {
    startLabel: "02 PM",
    endLabel: "04 PM",
    startHourIst: 14,
    endHourIst: 16,
    avgAqi,
    avgPm25,
    reason: REASONS.defaultOutdoor,
  };
  return {
    safestOutdoorWindow: afternoon,
    safeVentilationWindow: afternoon,
    peakSmogWindow: {
      startLabel: "06 AM",
      endLabel: "09 AM",
      startHourIst: 6,
      endHourIst: 9,
      avgAqi,
      avgPm25,
      reason: REASONS.defaultPeak,
    },
    crossVentilationAdvised: avgPm25 < FORECAST.CROSS_VENTILATION_MAX_PM25,
  };
}

function isDaylight(point: HourlyAqiPoint | undefined): boolean {
  return (
    point !== undefined &&
    point.hourIst >= FORECAST.DAYLIGHT_START_HOUR &&
    point.hourIst <= FORECAST.DAYLIGHT_END_HOUR
  );
}

/**
 * Scans the 24-hour forecast for the cleanest 2-hour ventilation slot, the cleanest
 * daylight 2-hour outdoor slot, and the dirtiest 3-hour peak-smog slot.
 * Fewer than three valid points, or no gap-free span, falls back to typical Indian winter
 * defaults. Daylight means a slot starting between 06:00 and 20:00 IST.
 * @param hourly Hourly forecast points in chronological order.
 */
export function analyzeHourlyWindows(hourly: readonly HourlyAqiPoint[]): DailyWindows {
  const ventSpans = allSpans(hourly, FORECAST.VENTILATION_SPAN_HOURS);
  const peakSpans = allSpans(hourly, FORECAST.PEAK_SPAN_HOURS);
  const cleanest = pickBy(ventSpans, (c, b) => c.avgPm < b.avgPm);
  const peak = pickBy(peakSpans, (c, b) => c.avgPm > b.avgPm);

  const validPoints = hourly.filter((p) => p.dataAvailable !== false);
  if (validPoints.length < FORECAST.MIN_POINTS_FOR_ANALYSIS || !cleanest || !peak) {
    return defaultWindows(validPoints);
  }

  const daylight = ventSpans.filter((span) => isDaylight(hourly[span.start]));
  const outdoor = pickBy(daylight, (c, b) => c.avgPm < b.avgPm) ?? cleanest;
  const crossVentilationAdvised = cleanest.avgPm < FORECAST.CROSS_VENTILATION_MAX_PM25;

  return {
    safestOutdoorWindow: toTimeWindow(
      hourly,
      outdoor,
      FORECAST.VENTILATION_SPAN_HOURS,
      REASONS.outdoor,
    ),
    safeVentilationWindow: toTimeWindow(
      hourly,
      cleanest,
      FORECAST.VENTILATION_SPAN_HOURS,
      crossVentilationAdvised ? REASONS.ventilate : REASONS.purgeOnly,
    ),
    peakSmogWindow: toTimeWindow(hourly, peak, FORECAST.PEAK_SPAN_HOURS, REASONS.peak),
    crossVentilationAdvised,
  };
}
