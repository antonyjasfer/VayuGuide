"use client";

import { useState, type JSX } from "react";
import type { LanguagePreference } from "@/lib/domain/types";
import type { RecommendationsResponsePayload } from "@/lib/schemas";
import { AdvisoryHeader } from "./advisory/AdvisoryHeader";
import { AlternativesPanel, IaqPanel, RoutinePanel, TabPanel } from "./advisory/AdvisoryPanels";
import { AdvisoryTabList, type TabKey } from "./advisory/AdvisoryTabList";

interface AdvisoryTabsProps {
  advisory: RecommendationsResponsePayload | null;
  isLoading: boolean;
  error: string | null;
  onRegenerate: () => void;
  /** Language of the generated plan, exposed via `lang` for screen readers (WCAG 3.1.2). */
  language?: LanguagePreference;
}

function statusText(isLoading: boolean, hasPlan: boolean): string {
  if (isLoading) return "Updating your advisory plan…";
  return hasPlan ? "Advisory plan ready." : "";
}

/**
 * Accessible tabbed workspace for the three advisory pillars: daily routine, indoor-air hacks
 * and sustainable alternatives.
 */
export function AdvisoryTabs({
  advisory,
  isLoading,
  error,
  onRegenerate,
  language = "en",
}: AdvisoryTabsProps): JSX.Element {
  const [activeTab, setActiveTab] = useState<TabKey>("routine");
  const plan = advisory?.plan;
  const panel = { activeTab, language };

  return (
    <section
      aria-labelledby="advisory-heading"
      aria-busy={isLoading}
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <AdvisoryHeader {...{ advisory, isLoading, language, onRegenerate }} />
      {error ? (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-900"
        >
          {error}
        </div>
      ) : null}
      <AdvisoryTabList activeTab={activeTab} onSelect={setActiveTab} />
      <p role="status" className="sr-only">
        {statusText(isLoading, Boolean(advisory))}
      </p>
      <div className="mt-4">
        {plan ? null : (
          <p className="py-6 text-center text-sm text-slate-700">
            Building your personalized air quality advisory plan...
          </p>
        )}
        <TabPanel tab="routine" {...panel} className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {plan ? <RoutinePanel routine={plan.routine} /> : null}
        </TabPanel>
        <TabPanel tab="iaq" {...panel} className="space-y-4">
          {plan ? <IaqPanel strategy={plan.iaqStrategy} /> : null}
        </TabPanel>
        <TabPanel tab="alternatives" {...panel} className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {plan ? <AlternativesPanel alternatives={plan.sustainableAlternatives} /> : null}
        </TabPanel>
      </div>
    </section>
  );
}
