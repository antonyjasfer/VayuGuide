import { memo } from "react";
import { Clock, RefreshCw, ShieldCheck, Wind } from "lucide-react";
import type { AqiSnapshot } from "@/lib/domain/types";
import { getCategoryMetadata } from "@/lib/domain/naqi";
import { AqiSeverityBadge } from "./AqiSeverityBadge";
import { AqiHourlyChart } from "./AqiHourlyChart";

interface AqiOverviewProps {
  aqi: AqiSnapshot | null;
  isLoading: boolean;
  error: string | null;
  onRefresh: () => void;
}

/**
 * Displays live Indian CPCB NAQI telemetry, pollutant breakdown, IST timestamp, and 24h chart.
 * Memoised: profile edits re-render the workspace, but this (SVG-heavy) panel only depends
 * on the snapshot, so it skips those renders.
 */
export const AqiOverview = memo(function AqiOverview({
  aqi,
  isLoading,
  error,
  onRefresh,
}: AqiOverviewProps) {
  const meta = aqi ? getCategoryMetadata(aqi.cpcbAqi) : null;

  return (
    <section
      aria-labelledby="aqi-overview-heading"
      aria-busy={isLoading}
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="aqi-overview-heading" className="text-base font-semibold text-slate-900">
            Live Indian CPCB Air Quality Telemetry
          </h2>
          {aqi ? (
            <p className="mt-0.5 text-sm text-slate-700">
              {aqi.location.name}
              {aqi.location.state ? `, ${aqi.location.state}` : ""} (
              {aqi.location.latitude.toFixed(2)}°N, {aqi.location.longitude.toFixed(2)}°E)
            </p>
          ) : (
            <p className="mt-0.5 text-sm text-slate-700">Fetching live station telemetry...</p>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            if (!isLoading) onRefresh();
          }}
          aria-disabled={isLoading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 aria-disabled:cursor-not-allowed aria-disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`} aria-hidden="true" />
          {isLoading ? "Refreshing..." : "Refresh Live AQI"}
        </button>
      </div>

      {error ? (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-900"
        >
          {error}
        </div>
      ) : null}

      <div className="mt-4">
        {aqi && aqi.dataAvailable === false ? (
          <div className="rounded-lg border border-slate-300 bg-slate-50 p-6 text-center text-sm font-medium text-slate-900">
            No live pollutant readings are available for {aqi.location.name} right now. Try
            refreshing in a few minutes or pick a nearby city.
          </div>
        ) : aqi && meta ? (
          <>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 lg:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <AqiSeverityBadge aqi={aqi.cpcbAqi} category={aqi.category} />
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                    Dominant Pollutant: {aqi.dominantPollutant}
                  </span>
                </div>

                <p className="mt-3 text-sm leading-relaxed text-slate-800">
                  {meta.healthStatement}
                </p>

                <div className="mt-3 flex items-start gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800">
                  <ShieldCheck
                    className="mt-0.5 h-4 w-4 shrink-0 text-slate-700"
                    aria-hidden="true"
                  />
                  <span>{meta.maskGuidance}</span>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                  Source &amp; Freshness
                </h3>
                <dl className="mt-2.5 space-y-2.5 text-xs text-slate-800">
                  <div>
                    <dt className="flex items-center gap-1.5 font-semibold text-slate-900">
                      <Wind className="h-3.5 w-3.5 shrink-0 text-slate-700" aria-hidden="true" />
                      Data Source
                    </dt>
                    <dd className="mt-0.5 pl-5 text-slate-700">{aqi.source}</dd>
                  </div>
                  <div>
                    <dt className="flex items-center gap-1.5 font-semibold text-slate-900">
                      <Clock className="h-3.5 w-3.5 shrink-0 text-slate-700" aria-hidden="true" />
                      Updated (IST)
                    </dt>
                    <dd className="mt-0.5 pl-5 text-slate-700">{aqi.fetchedAtIst}</dd>
                  </div>
                </dl>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
              {aqi.subIndices.map((item) => (
                <div
                  key={item.pollutant}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2.5"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-900">{item.label}</span>
                    <span className="font-medium text-slate-700">SI: {item.subIndex}</span>
                  </div>
                  <p className="mt-1 text-base font-bold text-slate-900">
                    {item.concentration}{" "}
                    <span className="text-xs font-normal text-slate-700">{item.unit}</span>
                  </p>
                </div>
              ))}
            </div>

            <AqiHourlyChart hourly={aqi.hourly} windows={aqi.windows} />
          </>
        ) : (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-700">
            Loading live Indian CPCB AQI readings...
          </div>
        )}
      </div>
    </section>
  );
});
