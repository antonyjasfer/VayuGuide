import { Clock, ShieldCheck, Wind } from "lucide-react";
import { getCategoryMetadata } from "@/lib/domain/naqi";
import type { AqiSnapshot } from "@/lib/domain/types";
import { AqiHourlyChart } from "../AqiHourlyChart";
import { AqiSeverityBadge } from "../AqiSeverityBadge";
import type { JSX } from "react";

function HealthSummary({ aqi }: { aqi: AqiSnapshot }): JSX.Element {
  const meta = getCategoryMetadata(aqi.cpcbAqi);
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 lg:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <AqiSeverityBadge aqi={aqi.cpcbAqi} category={aqi.category} />
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-700">
          Dominant Pollutant: {aqi.dominantPollutant}
        </span>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-slate-800">{meta.healthStatement}</p>
      <div className="mt-3 flex items-start gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-slate-700" aria-hidden="true" />
        <span>{meta.maskGuidance}</span>
      </div>
    </div>
  );
}

function SourceCard({ aqi }: { aqi: AqiSnapshot }): JSX.Element {
  return (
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
  );
}

function PollutantGrid({ subIndices }: Pick<AqiSnapshot, "subIndices">): JSX.Element {
  return (
    <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
      {subIndices.map((item) => (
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
  );
}

/** Category badge, health and mask guidance, data freshness, pollutant sub-indices and chart. */
export function LiveReadings({ aqi }: { aqi: AqiSnapshot }): JSX.Element {
  return (
    <>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <HealthSummary aqi={aqi} />
        <SourceCard aqi={aqi} />
      </div>
      <PollutantGrid subIndices={aqi.subIndices} />
      <AqiHourlyChart hourly={aqi.hourly} windows={aqi.windows} />
    </>
  );
}
