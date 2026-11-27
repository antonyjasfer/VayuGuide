import { Calculator, HeartPulse, Leaf } from "lucide-react";
import type { ImpactBreakdownResult } from "@/lib/impact/calculator";

interface ImpactBreakdownProps {
  impact: ImpactBreakdownResult | null;
}

/**
 * Displays deterministic, quantified daily health exposure and weekly community emission impact.
 */
export function ImpactBreakdown({ impact }: ImpactBreakdownProps) {
  if (!impact) {
    return null;
  }

  return (
    <section
      aria-labelledby="impact-heading"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="impact-heading" className="text-base font-semibold text-slate-900">
            Quantified Health &amp; Emission Impact
          </h2>
          <p className="mt-0.5 text-sm text-slate-700">
            Deterministic calculation comparing baseline exposure against VayuGuide adjustments.
          </p>
        </div>
        <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-800">
          Transparent Math Engine
        </span>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
          <div className="flex items-center gap-2 text-emerald-950">
            <HeartPulse className="h-5 w-5 shrink-0" aria-hidden="true" />
            <h3 className="text-sm font-semibold">Direct Health Exposure Reduction</h3>
          </div>
          <div className="mt-3 flex items-baseline gap-3">
            <span className="text-3xl font-bold tracking-tight text-emerald-950">
              -{impact.health.dailyPm25ReductionUg} µg/day
            </span>
            <span className="rounded-full border border-emerald-300 bg-white px-2.5 py-0.5 text-xs font-semibold text-emerald-900">
              {impact.health.exposureReductionPercent}% lower PM2.5 inhaled
            </span>
          </div>
          <p className="mt-2 text-xs text-emerald-950">
            Baseline: <strong>{impact.health.baselineInhaledPm25UgDay} µg/day</strong> → With
            routine &amp; IAQ steps:{" "}
            <strong>{impact.health.optimizedInhaledPm25UgDay} µg/day</strong>
          </p>
        </div>

        <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-4">
          <div className="flex items-center gap-2 text-sky-950">
            <Leaf className="h-5 w-5 shrink-0" aria-hidden="true" />
            <h3 className="text-sm font-semibold">Community Emission Savings</h3>
          </div>
          <div className="mt-3 flex flex-wrap items-baseline gap-3">
            <span className="text-3xl font-bold tracking-tight text-sky-950">
              {impact.emissions.weeklyCo2AvoidedKg} kg CO₂/wk
            </span>
            <span className="rounded-full border border-sky-300 bg-white px-2.5 py-0.5 text-xs font-semibold text-sky-900">
              {impact.emissions.weeklyTailpipePm25AvoidedG} g tailpipe PM2.5 avoided
            </span>
          </div>
          <p className="mt-2 text-xs text-sky-950">{impact.emissions.recommendedSwapLabel}</p>
        </div>
      </div>

      <details className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
        <summary className="flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900">
          <Calculator className="h-4 w-4 text-slate-700" aria-hidden="true" />
          How we calculate impact (assumptions &amp; constants)
        </summary>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-slate-700">
          {impact.assumptions.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </details>
    </section>
  );
}
