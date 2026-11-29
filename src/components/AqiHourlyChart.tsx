import { buildChartGeometry, CHART, type ChartGeometry } from "@/lib/client/chartGeometry";
import type { DailyWindows, HourlyAqiPoint, TimeWindow } from "@/lib/domain/types";
import { ForecastTable } from "./chart/ForecastTable";
import type { JSX } from "react";

interface AqiHourlyChartProps {
  hourly: readonly HourlyAqiPoint[];
  windows: DailyWindows;
}

const range = (w: TimeWindow): string => `${w.startLabel} – ${w.endLabel}`;

/** Horizontal grid lines with their AQI values on the y-axis. */
function AxisTicks({ ticks, plotRight }: Pick<ChartGeometry, "ticks" | "plotRight">): JSX.Element {
  return (
    <>
      {ticks.map(({ value, y }) => (
        <g key={value}>
          <line
            x1={CHART.PAD_LEFT}
            y1={y}
            x2={plotRight}
            y2={y}
            className="stroke-slate-300"
            strokeDasharray="3 3"
          />
          <text
            x={CHART.PAD_LEFT - 8}
            y={y + 4}
            textAnchor="end"
            className="fill-slate-600 text-[11px] font-medium"
          >
            {value}
          </text>
        </g>
      ))}
    </>
  );
}

interface ForecastSvgProps {
  hourly: readonly HourlyAqiPoint[];
  safest: TimeWindow;
  peak: TimeWindow;
}

/** The plotted AQI line, area, axis ticks and hour labels. */
function ForecastSvg({ hourly, safest, peak }: ForecastSvgProps): JSX.Element {
  const { points, linePath, areaPath, ticks, plotRight } = buildChartGeometry(hourly);
  return (
    <svg
      viewBox={`0 0 ${CHART.WIDTH} ${CHART.HEIGHT}`}
      className="h-48 w-full overflow-visible"
      role="img"
      aria-label={`24-hour CPCB AQI forecast chart. Safest outdoor window is ${safest.startLabel} to ${safest.endLabel}. Peak smog window is ${peak.startLabel} to ${peak.endLabel}.`}
    >
      <AxisTicks ticks={ticks} plotRight={plotRight} />
      <path d={areaPath} className="fill-slate-900" fillOpacity="0.06" />
      <path
        d={linePath}
        fill="none"
        className="stroke-slate-900"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      {points.map(({ x, y, point, showLabel }) => (
        <g key={point.timeIso}>
          <circle cx={x} cy={y} r="3" className="fill-slate-900" />
          {showLabel ? (
            <text
              x={x}
              y={CHART.HEIGHT - 10}
              textAnchor="middle"
              className="fill-slate-700 text-[11px] font-medium"
            >
              {point.hourLabelIst}
            </text>
          ) : null}
        </g>
      ))}
    </svg>
  );
}

/**
 * Responsive SVG chart of the 24-hour CPCB AQI forecast with the safest and peak windows,
 * plus a data-table alternative. Renders nothing without forecast points.
 */
export function AqiHourlyChart({ hourly, windows }: AqiHourlyChartProps): JSX.Element | null {
  if (hourly.length === 0) return null;
  const { safestOutdoorWindow: safest, peakSmogWindow: peak } = windows;

  return (
    <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-900">
          24-Hour CPCB AQI Forecast Trajectory (IST)
        </h3>
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700">
          <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-300 bg-emerald-50 px-2 py-0.5 font-medium text-emerald-900">
            Safest Outdoor: {range(safest)}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-rose-300 bg-rose-50 px-2 py-0.5 font-medium text-rose-900">
            Peak Smog: {range(peak)}
          </span>
        </div>
      </div>
      <ForecastSvg hourly={hourly} safest={safest} peak={peak} />
      <ForecastTable hourly={hourly} />
    </div>
  );
}
