import { CheckCircle2, RefreshCw } from "lucide-react";
import type { LanguagePreference } from "@/lib/domain/types";
import type { RecommendationsResponsePayload } from "@/lib/schemas";
import type { JSX } from "react";

interface AdvisoryHeaderProps {
  advisory: RecommendationsResponsePayload | null;
  isLoading: boolean;
  language: LanguagePreference;
  onRegenerate: () => void;
}

const PENDING_HEADLINE =
  "Generating tailored Morning/Afternoon/Evening routines, IAQ hacks, and emission swaps...";

/** Plan heading, Gemini/rules engine badge and the Regenerate button. */
export function AdvisoryHeader({
  advisory,
  isLoading,
  language,
  onRegenerate,
}: AdvisoryHeaderProps): JSX.Element {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 id="advisory-heading" className="text-base font-semibold text-slate-900">
          Personalized Urban Smog Advisory Plan
        </h2>
        <p className="mt-0.5 text-sm text-slate-700" lang={advisory ? language : "en"}>
          {advisory?.plan.headline ?? PENDING_HEADLINE}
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
  );
}
