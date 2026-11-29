import type { HourlyAqiPoint } from "@/lib/domain/types";

/** SVG canvas and padding for the 24-hour forecast chart (viewBox units). */
export const CHART = {
  WIDTH: 720,
  HEIGHT: 210,
  PAD_LEFT: 42,
  PAD_RIGHT: 18,
  PAD_TOP: 18,
  PAD_BOTTOM: 34,
  /** The y-axis always shows at least the CPCB "Moderate" band. */
  MIN_CEILING_AQI: 200,
  /** Y-axis ceiling is rounded up to a multiple of this. */
  CEILING_STEP: 50,
  /** Every Nth hour gets an x-axis label. */
  LABEL_EVERY: 4,
} as const;

/** A plotted forecast point. */
export interface ChartPoint {
  readonly x: number;
  readonly y: number;
  readonly point: HourlyAqiPoint;
  readonly showLabel: boolean;
}

/** Everything the chart component needs to draw, computed without React. */
export interface ChartGeometry {
  readonly points: readonly ChartPoint[];
  readonly linePath: string;
  readonly areaPath: string;
  readonly ticks: ReadonlyArray<{ readonly value: number; readonly y: number }>;
  readonly plotRight: number;
}

const PLOT_W = CHART.WIDTH - CHART.PAD_LEFT - CHART.PAD_RIGHT;
const PLOT_H = CHART.HEIGHT - CHART.PAD_TOP - CHART.PAD_BOTTOM;
const BASELINE_Y = CHART.PAD_TOP + PLOT_H;

function yFor(aqi: number, ceiling: number): number {
  return CHART.PAD_TOP + PLOT_H - (Math.min(ceiling, aqi) / ceiling) * PLOT_H;
}

/**
 * Converts hourly AQI points into SVG coordinates, line/area paths and y-axis ticks.
 * A single point is centred horizontally.
 * @param hourly Forecast points in chronological order (non-empty).
 */
export function buildChartGeometry(hourly: readonly HourlyAqiPoint[]): ChartGeometry {
  const maxAqi = Math.max(CHART.MIN_CEILING_AQI, ...hourly.map((p) => p.cpcbAqi));
  const ceiling = Math.ceil(maxAqi / CHART.CEILING_STEP) * CHART.CEILING_STEP;
  const lastIndex = hourly.length - 1;
  const points = hourly.map((point, index) => ({
    x:
      lastIndex === 0 ? CHART.PAD_LEFT + PLOT_W / 2 : CHART.PAD_LEFT + (index / lastIndex) * PLOT_W,
    y: yFor(point.cpcbAqi, ceiling),
    point,
    showLabel: index % CHART.LABEL_EVERY === 0 || index === lastIndex,
  }));
  const linePath = points
    .map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");
  const firstX = points[0]?.x ?? CHART.PAD_LEFT;
  const lastX = points[lastIndex]?.x ?? CHART.PAD_LEFT + PLOT_W;
  const areaPath = `${linePath} L ${lastX.toFixed(1)} ${BASELINE_Y.toFixed(1)} L ${firstX.toFixed(1)} ${BASELINE_Y.toFixed(1)} Z`;
  const ticks = [0, Math.round(ceiling / 2), ceiling].map((value) => ({
    value,
    y: yFor(value, ceiling),
  }));
  return { points, linePath, areaPath, ticks, plotRight: CHART.PAD_LEFT + PLOT_W };
}
