"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { CalendarClock, CheckCircle2, Home, Leaf, RefreshCw, Shield } from "lucide-react";
import type { LanguagePreference } from "@/lib/domain/types";
import type { RecommendationsResponsePayload } from "@/lib/schemas";

interface AdvisoryTabsProps {
  advisory: RecommendationsResponsePayload | null;
  isLoading: boolean;
  error: string | null;
  onRegenerate: () => void;
  /** Language of the generated plan, exposed via `lang` for screen readers (WCAG 3.1.2). */
  language?: LanguagePreference;
}

type TabKey = "routine" | "iaq" | "alternatives";

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: "routine", label: "Low-Emission Daily Routine" },
  { key: "iaq", label: "Indoor Air Quality (IAQ) Hacks" },
  { key: "alternatives", label: "Sustainable Alternatives" },
];

/**
 * Interactive accessible tabbed workspace for the three core advisory pillars.
 */
export function AdvisoryTabs({
  advisory,
  isLoading,
  error,
  onRegenerate,
  language = "en",
}: AdvisoryTabsProps) {
  const [activeTab, setActiveTab] = useState<TabKey>("routine");
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const selectAndFocusTab = (index: number) => {
    const target = TABS[index];
    if (!target) return;
    setActiveTab(target.key);
    tabRefs.current[index]?.focus();
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      selectAndFocusTab((currentIndex + 1) % TABS.length);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      selectAndFocusTab((currentIndex - 1 + TABS.length) % TABS.length);
    } else if (event.key === "Home") {
      event.preventDefault();
      selectAndFocusTab(0);
    } else if (event.key === "End") {
      event.preventDefault();
      selectAndFocusTab(TABS.length - 1);
    }
  };

  return (
    <section
      aria-labelledby="advisory-heading"
      aria-busy={isLoading}
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="advisory-heading" className="text-base font-semibold text-slate-900">
            Personalized Urban Smog Advisory Plan
          </h2>
          <p className="mt-0.5 text-sm text-slate-700" lang={advisory ? language : "en"}>
            {advisory?.plan.headline ??
              "Generating tailored Morning/Afternoon/Evening routines, IAQ hacks, and emission swaps..."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {advisory ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-900">
              <CheckCircle2 className="h-3.5 w-3.5 text-slate-800" aria-hidden="true" />
              {advisory.engineBadge}
            </span>
          ) : null}
          <button
            type="button"
            onClick={() => {
              if (!isLoading) onRegenerate();
            }}
            // aria-disabled (not disabled) keeps keyboard focus on the button while busy.
            aria-disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 aria-disabled:cursor-not-allowed aria-disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            Regenerate Plan
          </button>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-900"
        >
          {error}
        </div>
      ) : null}

      <div
        role="tablist"
        aria-label="Advisory modules"
        className="mt-4 flex flex-wrap gap-2 border-b border-slate-200 pb-3"
      >
        {TABS.map((tab, index) => {
          const selected = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              ref={(el) => {
                tabRefs.current[index] = el;
              }}
              id={`tab-${tab.key}`}
              role="tab"
              type="button"
              aria-selected={selected}
              aria-controls={`panel-${tab.key}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActiveTab(tab.key)}
              onKeyDown={(e) => handleTabKeyDown(e, index)}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 ${
                selected
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100"
              }`}
            >
              {tab.key === "routine" ? (
                <CalendarClock className="h-4 w-4" aria-hidden="true" />
              ) : tab.key === "iaq" ? (
                <Home className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Leaf className="h-4 w-4" aria-hidden="true" />
              )}
              {tab.label}
            </button>
          );
        })}
      </div>

      <p role="status" className="sr-only">
        {isLoading ? "Updating your advisory plan…" : advisory ? "Advisory plan ready." : ""}
      </p>

      <div className="mt-4">
        {!advisory ? (
          <p className="py-6 text-center text-sm text-slate-700">
            Building your personalized air quality advisory plan...
          </p>
        ) : null}

        <div
          hidden={activeTab !== "routine"}
          tabIndex={0}
          id="panel-routine"
          role="tabpanel"
          lang={language}
          aria-labelledby="tab-routine"
          className="grid grid-cols-1 gap-4 lg:grid-cols-3"
        >
          {advisory ? (
            <>
              {advisory.plan.routine.map((slot) => (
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
                    <h3 className="mt-2.5 text-sm font-semibold text-slate-900">
                      {slot.actionTitle}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-700">{slot.guidance}</p>
                  </div>

                  <div className="mt-4 space-y-2 border-t border-slate-200 pt-3">
                    <p className="flex items-start gap-1.5 text-xs font-medium text-slate-900">
                      <Shield
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-700"
                        aria-hidden="true"
                      />
                      <span>{slot.maskAdvice}</span>
                    </p>
                    <p className="text-xs text-slate-700">
                      <strong className="text-slate-900">Why this matters:</strong>{" "}
                      {slot.whyThisMatters}
                    </p>
                  </div>
                </article>
              ))}
            </>
          ) : null}
        </div>

        <div
          hidden={activeTab !== "iaq"}
          tabIndex={0}
          id="panel-iaq"
          role="tabpanel"
          lang={language}
          aria-labelledby="tab-iaq"
          className="space-y-4"
        >
          {advisory ? (
            <>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-emerald-950">
                    Safe Ventilation Window
                  </h3>
                  <p className="mt-1 text-sm text-emerald-950">
                    {advisory.plan.iaqStrategy.ventilationRule}
                  </p>
                </div>
                <div className="rounded-lg border border-rose-200 bg-rose-50/60 p-3.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-rose-950">
                    Keep-Sealed Window
                  </h3>
                  <p className="mt-1 text-sm text-rose-950">
                    {advisory.plan.iaqStrategy.keepSealedRule}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {advisory.plan.iaqStrategy.hacks.map((hack) => (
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
                    <p className="mt-2.5 border-t border-slate-200 pt-2 text-xs text-slate-700">
                      <strong className="text-slate-900">Why this matters:</strong>{" "}
                      {hack.whyThisMatters}
                    </p>
                  </article>
                ))}
              </div>
            </>
          ) : null}
        </div>

        <div
          hidden={activeTab !== "alternatives"}
          tabIndex={0}
          id="panel-alternatives"
          role="tabpanel"
          lang={language}
          aria-labelledby="tab-alternatives"
          className="grid grid-cols-1 gap-4 md:grid-cols-3"
        >
          {advisory ? (
            <>
              {advisory.plan.sustainableAlternatives.map((alt) => (
                <article
                  key={alt.title}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                >
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">{alt.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-700">{alt.swapAction}</p>
                  </div>
                  <div className="mt-4 space-y-2 border-t border-slate-200 pt-3">
                    <p className="text-xs font-semibold text-emerald-900">
                      {alt.estimatedImpactNote}
                    </p>
                    <p className="text-xs text-slate-700">
                      <strong className="text-slate-900">Why this matters:</strong>{" "}
                      {alt.whyThisMatters}
                    </p>
                  </div>
                </article>
              ))}
            </>
          ) : null}
        </div>
      </div>
    </section>
  );
}
