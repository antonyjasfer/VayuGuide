import { memo, type JSX } from "react";
import type { AqiSnapshot } from "@/lib/domain/types";
import { LiveReadings } from "./overview/LiveReadings";
import { OverviewHeader } from "./overview/OverviewHeader";

interface AqiOverviewProps {
  aqi: AqiSnapshot | null;
  isLoading: boolean;
  error: string | null;
  onRefresh: () => void;
}

function OverviewBody({ aqi }: { aqi: AqiSnapshot | null }): JSX.Element {
  if (!aqi) {
    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-700">
        Loading live Indian CPCB AQI readings...
      </div>
    );
  }
  if (aqi.dataAvailable === false) {
    return (
      <div className="rounded-lg border border-slate-300 bg-slate-50 p-6 text-center text-sm font-medium text-slate-900">
        No live pollutant readings are available for {aqi.location.name} right now. Try refreshing
        in a few minutes or pick a nearby city.
      </div>
    );
  }
  return <LiveReadings aqi={aqi} />;
}

/**
 * Live Indian CPCB NAQI telemetry: category, pollutant breakdown, IST timestamp and 24 h chart.
 * Memoised: profile edits re-render the workspace, but this (SVG-heavy) panel only depends
 * on the snapshot, so it skips those renders.
 */
export const AqiOverview = memo(function AqiOverview({
  aqi,
  isLoading,
  error,
  onRefresh,
}: AqiOverviewProps): JSX.Element {
  return (
    <section
      aria-labelledby="aqi-overview-heading"
      aria-busy={isLoading}
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <OverviewHeader aqi={aqi} isLoading={isLoading} onRefresh={onRefresh} />
      {error ? (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-900"
        >
          {error}
        </div>
      ) : null}
      <div className="mt-4">
        <OverviewBody aqi={aqi} />
      </div>
    </section>
  );
});
