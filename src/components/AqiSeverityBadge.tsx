import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Info,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import type { CpcbCategory } from "@/lib/aqi/types";
import { getCpcbCategoryMetadata } from "@/lib/aqi/cpcb";

interface AqiSeverityBadgeProps {
  aqi: number;
  category: CpcbCategory;
}

function renderCategoryIcon(category: CpcbCategory) {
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

/**
 * Color-blind safe CPCB AQI severity indicator combining color, icon, numeric AQI, and category label.
 */
export function AqiSeverityBadge({ aqi, category }: AqiSeverityBadgeProps) {
  const meta = getCpcbCategoryMetadata(aqi);

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-semibold ${meta.badgeClasses}`}
    >
      {renderCategoryIcon(category)}
      <span>
        CPCB AQI {aqi} · {category}
      </span>
    </span>
  );
}
