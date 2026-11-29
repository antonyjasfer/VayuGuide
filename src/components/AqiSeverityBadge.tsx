import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Info,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import type { CpcbCategory } from "@/lib/domain/types";
import type { JSX } from "react";

interface AqiSeverityBadgeProps {
  aqi: number;
  category: CpcbCategory;
}

function renderCategoryIcon(category: CpcbCategory): JSX.Element {
  switch (category) {
    case "Good":
      return <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case "Satisfactory":
      return <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case "Moderate":
      return <Info className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case "Poor":
      return <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case "Very Poor":
      return <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case "Severe":
      return <AlertOctagon className="h-4 w-4 shrink-0" aria-hidden="true" />;
  }
}

/** Light-theme Tailwind classes per category; dark mode remaps the palette in globals.css. */
const CATEGORY_BADGE_CLASSES: Readonly<Record<CpcbCategory, string>> = {
  Good: "bg-emerald-50 text-emerald-900 border-emerald-300",
  Satisfactory: "bg-lime-50 text-lime-900 border-lime-300",
  Moderate: "bg-amber-50 text-amber-900 border-amber-300",
  Poor: "bg-orange-50 text-orange-950 border-orange-300",
  "Very Poor": "bg-rose-50 text-rose-950 border-rose-300",
  Severe: "bg-red-100 text-red-950 border-red-400",
};

/**
 * Color-blind safe CPCB AQI severity indicator combining color, icon, numeric AQI, and category label.
 */
export function AqiSeverityBadge({ aqi, category }: AqiSeverityBadgeProps): JSX.Element {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-semibold ${CATEGORY_BADGE_CLASSES[category]}`}
    >
      {renderCategoryIcon(category)}
      <span>
        CPCB AQI {aqi} · {category}
      </span>
    </span>
  );
}
