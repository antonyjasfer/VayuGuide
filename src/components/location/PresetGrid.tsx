import { Sparkles } from "lucide-react";
import type { EvaluatorPreset } from "@/lib/domain/types";
import { EVALUATOR_PRESETS } from "@/lib/presets";
import type { JSX } from "react";

interface PresetGridProps {
  activePresetId: string | null;
  onSelect: (preset: EvaluatorPreset) => void;
}

const BASE =
  "flex flex-col items-start rounded-lg border px-3.5 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2";
const SELECTED = "border-slate-900 bg-slate-900 text-white";
const IDLE =
  "border-slate-200 bg-slate-50 text-slate-900 hover:border-slate-300 hover:bg-slate-100";

/** One-click evaluator scenarios (toggle buttons with `aria-pressed`). */
export function PresetGrid({ activePresetId, onSelect }: PresetGridProps): JSX.Element {
  return (
    <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
      {EVALUATOR_PRESETS.map((preset) => {
        const isSelected = activePresetId === preset.id;
        return (
          <button
            key={preset.id}
            type="button"
            onClick={() => onSelect(preset)}
            aria-pressed={isSelected}
            className={`${BASE} ${isSelected ? SELECTED : IDLE}`}
          >
            <span className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wide opacity-90">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              {preset.shortTag}
            </span>
            <span className="mt-1 text-sm font-medium leading-snug">{preset.label}</span>
          </button>
        );
      })}
    </div>
  );
}
