import { RefreshCw } from "lucide-react";
import type { AqiSnapshot } from "@/lib/domain/types";
import type { JSX } from "react";

interface OverviewHeaderProps {
  aqi: AqiSnapshot | null;
  isLoading: boolean;
  onRefresh: () => void;
}

/** Section title, location line and the Refresh button. */
export function OverviewHeader({ aqi, isLoading, onRefresh }: OverviewHeaderProps): JSX.Element {
  return (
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
  );
}
