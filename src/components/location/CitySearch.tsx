import { Search } from "lucide-react";
import { useId, useRef, type JSX } from "react";
import type { CitySearchState } from "@/hooks/useCitySearch";
import type { GeocodeLocation } from "@/lib/domain/types";

const SUGGESTION_CLASSES =
  "flex w-full items-center justify-between px-3.5 py-2.5 text-left text-sm text-slate-900 hover:bg-slate-50 focus-visible:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-900";

interface SearchSuggestionsProps {
  results: readonly GeocodeLocation[];
  onChoose: (location: GeocodeLocation) => void;
}

/** Matching places as buttons; renders nothing when there are no results. */
function SearchSuggestions({ results, onChoose }: SearchSuggestionsProps): JSX.Element | null {
  if (results.length === 0) return null;
  return (
    <div
      role="region"
      aria-label="City search suggestions"
      className="mt-1.5 rounded-lg border border-slate-200 bg-white shadow-md"
    >
      <ul className="divide-y divide-slate-100">
        {results.map((loc) => (
          <li key={loc.id}>
            <button type="button" onClick={() => onChoose(loc)} className={SUGGESTION_CLASSES}>
              <span className="font-medium">{loc.displayName}</span>
              <span className="text-xs text-slate-600">
                {loc.latitude.toFixed(2)}°N, {loc.longitude.toFixed(2)}°E
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface CitySearchProps {
  search: CitySearchState;
  onSelectLocation: (location: GeocodeLocation) => void;
}

/** Labelled city search box with a status line and a list of matching places. */
export function CitySearch({ search, onSelectLocation }: CitySearchProps): JSX.Element {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  const choose = (location: GeocodeLocation): void => {
    search.reset();
    onSelectLocation(location);
    // The chosen button unmounts; keep keyboard users in a sensible place.
    inputRef.current?.focus();
  };

  return (
    <div className="relative flex-1">
      <label htmlFor={inputId} className="block text-sm font-medium text-slate-800">
        Search any Indian city or town
      </label>
      <div className="relative mt-1.5">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-600"
          aria-hidden="true"
        />
        <input
          id={inputId}
          ref={inputRef}
          type="search"
          value={search.query}
          onChange={(e) => search.setQuery(e.target.value)}
          placeholder="e.g., Lucknow, Patna, Pune, Ahmedabad, Jaipur..."
          autoComplete="off"
          className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-500 focus-visible:border-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
        />
      </div>
      <p role="status" className="mt-1 min-h-4 text-xs text-slate-700">
        {search.isSearching ? "Searching Indian cities…" : (search.message ?? "")}
      </p>
      <SearchSuggestions results={search.results} onChoose={choose} />
    </div>
  );
}
