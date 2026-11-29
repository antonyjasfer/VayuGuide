import type { HourlyAqiPoint } from "@/lib/domain/types";
import type { JSX } from "react";

/** Text alternative to the forecast chart: every hour as a table row (collapsed by default). */
export function ForecastTable({ hourly }: { hourly: readonly HourlyAqiPoint[] }): JSX.Element {
  return (
    <details className="mt-3 rounded-lg border border-slate-200 bg-white px-3 py-2">
      <summary className="cursor-pointer text-sm font-medium text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900">
        Show hourly forecast as a table
      </summary>
      <div
        role="region"
        aria-label="Hourly forecast table"
        tabIndex={0}
        className="mt-2 max-h-64 overflow-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
      >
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
  );
}
