import { CalendarClock, Home, Leaf, type LucideIcon } from "lucide-react";
import { useRef, type JSX, type KeyboardEvent } from "react";

/** Identifier of each advisory tab. */
export type TabKey = "routine" | "iaq" | "alternatives";

/** Tab order, labels and icons. */
export const TABS: ReadonlyArray<{ key: TabKey; label: string; Icon: LucideIcon }> = [
  { key: "routine", label: "Low-Emission Daily Routine", Icon: CalendarClock },
  { key: "iaq", label: "Indoor Air Quality (IAQ) Hacks", Icon: Home },
  { key: "alternatives", label: "Sustainable Alternatives", Icon: Leaf },
];

/** WAI-ARIA tabs keyboard model: key → index of the tab to focus. */
const KEY_TARGET: Readonly<Record<string, (current: number, count: number) => number>> = {
  ArrowRight: (current, count) => (current + 1) % count,
  ArrowLeft: (current, count) => (current - 1 + count) % count,
  Home: () => 0,
  End: (_current, count) => count - 1,
};

interface AdvisoryTabListProps {
  activeTab: TabKey;
  onSelect: (tab: TabKey) => void;
}

const TAB_BASE =
  "inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2";
const TAB_SELECTED = "bg-slate-900 text-white";
const TAB_IDLE = "border border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100";

/** Accessible tab list with roving tabindex and Arrow/Home/End navigation. */
export function AdvisoryTabList({ activeTab, onSelect }: AdvisoryTabListProps): JSX.Element {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number): void => {
    const target = KEY_TARGET[event.key]?.(index, TABS.length);
    const tab = target === undefined ? undefined : TABS[target];
    if (target === undefined || !tab) return;
    event.preventDefault();
    onSelect(tab.key);
    tabRefs.current[target]?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label="Advisory modules"
      className="mt-4 flex flex-wrap gap-2 border-b border-slate-200 pb-3"
    >
      {TABS.map(({ key, label, Icon }, index) => {
        const selected = activeTab === key;
        return (
          <button
            key={key}
            ref={(el) => {
              tabRefs.current[index] = el;
            }}
            id={`tab-${key}`}
            role="tab"
            type="button"
            aria-selected={selected}
            aria-controls={`panel-${key}`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onSelect(key)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={`${TAB_BASE} ${selected ? TAB_SELECTED : TAB_IDLE}`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            {label}
          </button>
        );
      })}
    </div>
  );
}
