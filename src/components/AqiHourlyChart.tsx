import type { DailyWindows, HourlyAqiPoint } from "@/lib/domain/types";

interface AqiHourlyChartProps {
  hourly: HourlyAqiPoint[];
  windows: DailyWindows;
}

/**
 * Lightweight, accessible responsive SVG chart displaying the 24-hour CPCB AQI & PM2.5 curve.
 */
export function AqiHourlyChart({ hourly, windows }: AqiHourlyChartProps) {
  if (hourly.length === 0) {
    return null;
  }

  const width = 720;
  const height = 210;
  const padLeft = 42;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxAqi = Math.max(200, ...hourly.map((point) => point.cpcbAqi));
  const yCeiling = Math.ceil(maxAqi / 50) * 50;

  const coords = hourly.map((point, index) => {
    const x =
      hourly.length === 1 ? padLeft + plotW / 2 : padLeft + (index / (hourly.length - 1)) * plotW;
    const y = padTop + plotH - (Math.min(yCeiling, point.cpcbAqi) / yCeiling) * plotH;
    return { x, y, point };
  });

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(" ");

  const firstX = coords[0]?.x ?? padLeft;
  const lastX = coords[coords.length - 1]?.x ?? padLeft + plotW;
  const baselineY = padTop + plotH;
  const areaPath = `${linePath} L ${lastX.toFixed(1)} ${baselineY.toFixed(1)} L ${firstX.toFixed(1)} ${baselineY.toFixed(1)} Z`;

  const yTicks = [0, Math.round(yCeiling / 2), yCeiling];

  return (
    <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-900">
          24-Hour CPCB AQI Forecast Trajectory (IST)
        </h3>
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700">
          <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-300 bg-emerald-50 px-2 py-0.5 font-medium text-emerald-900">
            Safest Outdoor: {windows.safestOutdoorWindow.startLabel} –{" "}
            {windows.safestOutdoorWindow.endLabel}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-rose-300 bg-rose-50 px-2 py-0.5 font-medium text-rose-900">
            Peak Smog: {windows.peakSmogWindow.startLabel} – {windows.peakSmogWindow.endLabel}
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-48 w-full overflow-visible"
        role="img"
        aria-label={`24-hour CPCB AQI forecast chart. Safest outdoor window is ${windows.safestOutdoorWindow.startLabel} to ${windows.safestOutdoorWindow.endLabel}. Peak smog window is ${windows.peakSmogWindow.startLabel} to ${windows.peakSmogWindow.endLabel}.`}
      >
        {yTicks.map((tick) => {
          const y = padTop + plotH - (tick / yCeiling) * plotH;
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                y1={y}
                x2={padLeft + plotW}
                y2={y}
                className="stroke-slate-300"
                strokeDasharray="3 3"
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-600 text-[11px] font-medium"
              >
                {tick}
              </text>
            </g>
          );
        })}

        <path d={areaPath} className="fill-slate-900" fillOpacity="0.06" />
        <path
          d={linePath}
          fill="none"
          className="stroke-slate-900"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />

        {coords.map((c, idx) => {
          const showXLabel = idx % 4 === 0 || idx === coords.length - 1;
          return (
            <g key={c.point.timeIso}>
              <circle cx={c.x} cy={c.y} r="3" className="fill-slate-900" />
              {showXLabel ? (
                <text
                  x={c.x}
                  y={height - 10}
                  textAnchor="middle"
                  className="fill-slate-700 text-[11px] font-medium"
                >
                  {c.point.hourLabelIst}
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>

      <details className="mt-3 rounded-lg border border-slate-200 bg-white px-3 py-2">
        <summary className="cursor-pointer text-sm font-medium text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900">
          Show hourly forecast as a table
        </summary>
        <div className="mt-2 max-h-64 overflow-auto">
          <table className="w-full text-left text-xs text-slate-800">
            <caption className="sr-only">Hourly CPCB AQI forecast (IST)</caption>
            <thead>
              <tr className="border-b border-slate-200">
                <th scope="col" className="py-1 pr-3 font-semibold">
                  Hour (IST)
                </th>
                <th scope="col" className="py-1 pr-3 font-semibold">
                  CPCB AQI
                </th>
                <th scope="col" className="py-1 pr-3 font-semibold">
                  Category
                </th>
                <th scope="col" className="py-1 font-semibold">
                  PM2.5 (µg/m³)
                </th>
              </tr>
            </thead>
            <tbody>
              {hourly.map((point) => (
                <tr key={point.timeIso} className="border-b border-slate-100">
                  <th scope="row" className="py-1 pr-3 font-medium">
                    {point.hourLabelIst}
                  </th>
                  <td className="py-1 pr-3">{point.cpcbAqi}</td>
                  <td className="py-1 pr-3">{point.category}</td>
                  <td className="py-1">{point.pm2_5}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
