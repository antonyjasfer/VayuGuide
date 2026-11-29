import { Shield } from "lucide-react";
import type { LanguagePreference } from "@/lib/domain/types";
import type { AdvisoryPlan } from "@/lib/schemas";
import type { TabKey } from "./AdvisoryTabList";
import type { JSX, ReactNode } from "react";

interface TabPanelProps {
  tab: TabKey;
  activeTab: TabKey;
  language: LanguagePreference;
  className: string;
  children: ReactNode;
}

/** Tab panel that always stays mounted (so `aria-controls` resolves) and hides when inactive. */
export function TabPanel({
  tab,
  activeTab,
  language,
  className,
  children,
}: TabPanelProps): JSX.Element {
  return (
    <div
      hidden={activeTab !== tab}
      tabIndex={0}
      id={`panel-${tab}`}
      role="tabpanel"
      lang={language}
      aria-labelledby={`tab-${tab}`}
      className={className}
    >
      {children}
    </div>
  );
}

function WhyThisMatters({
  text,
  className = "text-xs text-slate-700",
}: {
  text: string;
  className?: string;
}): JSX.Element {
  return (
    <p className={className}>
      <strong className="text-slate-900">Why this matters:</strong> {text}
    </p>
  );
}

/** Morning / Afternoon / Evening routine cards. */
export function RoutinePanel({ routine }: { routine: AdvisoryPlan["routine"] }): JSX.Element {
  return (
    <>
      {routine.map((slot) => (
        <article
          key={slot.period}
          className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="rounded-md bg-slate-900 px-2.5 py-0.5 text-xs font-semibold text-white">
                {slot.period}
              </span>
              <span className="text-xs font-medium text-slate-700">{slot.timeWindow}</span>
            </div>
            <h3 className="mt-2.5 text-sm font-semibold text-slate-900">{slot.actionTitle}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-700">{slot.guidance}</p>
          </div>
          <div className="mt-4 space-y-2 border-t border-slate-200 pt-3">
            <p className="flex items-start gap-1.5 text-xs font-medium text-slate-900">
              <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-700" aria-hidden="true" />
              <span>{slot.maskAdvice}</span>
            </p>
            <WhyThisMatters text={slot.whyThisMatters} />
          </div>
        </article>
      ))}
    </>
  );
}

/** Ventilation / keep-sealed rules plus budget-tiered indoor-air hacks. */
export function IaqPanel({ strategy }: { strategy: AdvisoryPlan["iaqStrategy"] }): JSX.Element {
  return (
    <>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3.5">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-emerald-950">
            Safe Ventilation Window
          </h3>
          <p className="mt-1 text-sm text-emerald-950">{strategy.ventilationRule}</p>
        </div>
        <div className="rounded-lg border border-rose-200 bg-rose-50/60 p-3.5">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-rose-950">
            Keep-Sealed Window
          </h3>
          <p className="mt-1 text-sm text-rose-950">{strategy.keepSealedRule}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {strategy.hacks.map((hack) => (
          <article
            key={hack.title}
            className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">{hack.title}</h3>
              <span className="rounded-full border border-slate-300 bg-white px-2.5 py-0.5 text-xs font-medium text-slate-800">
                {hack.budgetTier}
              </span>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-slate-700">{hack.action}</p>
            <WhyThisMatters
              text={hack.whyThisMatters}
              className="mt-2.5 border-t border-slate-200 pt-2 text-xs text-slate-700"
            />
          </article>
        ))}
      </div>
    </>
  );
}

/** Commute and community emission swaps. */
export function AlternativesPanel({
  alternatives,
}: {
  alternatives: AdvisoryPlan["sustainableAlternatives"];
}): JSX.Element {
  return (
    <>
      {alternatives.map((alt) => (
        <article
          key={alt.title}
          className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4"
        >
          <div>
            <h3 className="text-sm font-semibold text-slate-900">{alt.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-700">{alt.swapAction}</p>
          </div>
          <div className="mt-4 space-y-2 border-t border-slate-200 pt-3">
            <p className="text-xs font-semibold text-emerald-900">{alt.estimatedImpactNote}</p>
            <WhyThisMatters text={alt.whyThisMatters} />
          </div>
        </article>
      ))}
    </>
  );
}
