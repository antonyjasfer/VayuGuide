"use client";

import { LocateFixed, MapPin } from "lucide-react";
import { useCitySearch } from "@/hooks/useCitySearch";
import { useGeolocation } from "@/hooks/useGeolocation";
import type { EvaluatorPreset, GeocodeLocation } from "@/lib/domain/types";
import { CitySearch } from "./location/CitySearch";
import { PresetGrid } from "./location/PresetGrid";
import type { JSX } from "react";

interface LocationSelectorProps {
  activeLocation: GeocodeLocation;
  activePresetId: string | null;
  isLoadingAqi: boolean;
  onSelectLocation: (location: GeocodeLocation) => void;
  onSelectPreset: (preset: EvaluatorPreset) => void;
}

const GPS_CLASSES =
  "inline-flex h-[42px] shrink-0 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-900 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 aria-disabled:cursor-not-allowed aria-disabled:opacity-60";

/** "Use GPS Location" button; `aria-disabled` while AQI loads so focus stays put. */
function GpsButton({ busy, onLocate }: { busy: boolean; onLocate: () => void }): JSX.Element {
  return (
    <button
      type="button"
      onClick={() => {
        if (!busy) onLocate();
      }}
      aria-disabled={busy}
      className={GPS_CLASSES}
    >
      <LocateFixed className="h-4 w-4 text-slate-700" aria-hidden="true" />
      Use GPS Location
    </button>
  );
}

/**
 * Location picker: one-click evaluator presets, debounced Indian city search and GPS lookup.
 */
export function LocationSelector({
  activeLocation,
  activePresetId,
  isLoadingAqi,
  onSelectLocation,
  onSelectPreset,
}: LocationSelectorProps): JSX.Element {
  const search = useCitySearch();
  const gps = useGeolocation(onSelectLocation);

  return (
    <section
      aria-labelledby="presets-heading"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="presets-heading" className="text-base font-semibold text-slate-900">
            1-Click Evaluator Scenarios &amp; Indian City Search
          </h2>
          <p className="mt-0.5 text-sm text-slate-700">
            Test live winter smog telemetry across Indian cities or search any town across India.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-800">
          <MapPin className="h-3.5 w-3.5 text-slate-700" aria-hidden="true" />
          Active: {activeLocation.displayName}
        </span>
      </div>
      <PresetGrid
        activePresetId={activePresetId}
        onSelect={(preset) => {
          search.reset();
          onSelectPreset(preset);
        }}
      />
      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
        <CitySearch search={search} onSelectLocation={onSelectLocation} />
        <GpsButton busy={isLoadingAqi} onLocate={gps.locate} />
      </div>
      <p role="status" className="mt-2 min-h-4 text-xs font-medium text-slate-700">
        {gps.status ?? ""}
      </p>
    </section>
  );
}
