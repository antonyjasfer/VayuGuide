import {
  AlertTriangle,
  CheckCircle2,
  Info,
  ListChecks,
  OctagonAlert,
  Shield,
  TrendingDown,
  TrendingUp,
  Minus,
  Wind,
} from "lucide-react";
import {
  MASK_COPY,
  VERDICT_COPY,
  type DecisionResult,
  type Trend,
  type Verdict,
} from "@/lib/domain/decisions";
import type { JSX, ReactNode } from "react";

interface DecisionPanelProps {
  decision: DecisionResult | null;
  /** False when the live feed had no readings; a verdict would then be misleading. */
  dataAvailable?: boolean;
}

const VERDICT_STYLE: Readonly<Record<Verdict, { classes: string; icon: ReactNode }>> = {
  go: {
    classes: "border-emerald-300 bg-emerald-50 text-emerald-950",
    icon: <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />,
  },
  caution: {
    classes: "border-amber-300 bg-amber-50 text-amber-950",
    icon: <Info className="h-5 w-5 shrink-0" aria-hidden="true" />,
  },
  limit: {
    classes: "border-orange-300 bg-orange-50 text-orange-950",
    icon: <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />,
  },
  avoid: {
    classes: "border-red-400 bg-red-50 text-red-950",
    icon: <OctagonAlert className="h-5 w-5 shrink-0" aria-hidden="true" />,
  },
};

const TREND_COPY: Readonly<Record<Trend, { text: string; icon: ReactNode }>> = {
  rising: {
    text: "Worsening over the next hours",
    icon: <TrendingUp className="h-4 w-4" aria-hidden="true" />,
  },
  falling: {
    text: "Improving over the next hours",
    icon: <TrendingDown className="h-4 w-4" aria-hidden="true" />,
  },
  steady: {
    text: "Steady over the next hours",
    icon: <Minus className="h-4 w-4" aria-hidden="true" />,
  },
};

const FACT_CLASSES =
  "flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900";

/** Verdict, mask grade, ventilation and trend — each as icon + text. */
function VerdictSummary({ decision }: { decision: DecisionResult }): JSX.Element {
  const verdict = VERDICT_STYLE[decision.outdoorVerdict];
  const trend = TREND_COPY[decision.trend];
  return (
    <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-4">
      <p
        className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-semibold md:col-span-1 ${verdict.classes}`}
      >
        {verdict.icon}
        <span>{VERDICT_COPY[decision.outdoorVerdict]}</span>
      </p>
      <p className={FACT_CLASSES}>
        <Shield className="h-4 w-4 shrink-0 text-slate-700" aria-hidden="true" />
        <span>{MASK_COPY[decision.maskLevel]}</span>
      </p>
      <p className={FACT_CLASSES}>
        <Wind className="h-4 w-4 shrink-0 text-slate-700" aria-hidden="true" />
        <span>{decision.ventilateNow ? "Open windows now" : "Keep windows shut"}</span>
      </p>
      <p className={FACT_CLASSES}>
        {trend.icon}
        <span>{trend.text}</span>
      </p>
    </div>
  );
}

/** Every rule that fired, with the live data behind it. */
function RuleList({ rules }: { rules: DecisionResult["rules"] }): JSX.Element {
  return (
    <>
      <h3 id="decision-why-heading" className="mt-5 text-sm font-semibold text-slate-900">
        Why this recommendation
      </h3>
      <ol aria-labelledby="decision-why-heading" className="mt-2 space-y-2">
        {rules.map((rule) => (
          <li
            key={rule.id}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5"
          >
            <p className="text-sm font-semibold text-slate-900">{rule.title}</p>
            <p className="mt-0.5 text-sm text-slate-700">{rule.detail}</p>
            <p className="mt-1 text-xs text-slate-700">
              <span className="font-semibold text-slate-900">Data:</span> {rule.evidence}
            </p>
          </li>
        ))}
      </ol>
    </>
  );
}

function DecisionBody({ decision, dataAvailable }: Required<DecisionPanelProps>): JSX.Element {
  if (!dataAvailable) {
    return (
      <p className="mt-2 text-sm font-medium text-slate-900">
        Live readings are unavailable for this location right now, so VayuGuide will not guess a
        verdict. Treat air quality as unknown, follow official CPCB/SAFAR advisories, and refresh
        shortly.
      </p>
    );
  }
  if (!decision) {
    return (
      <p className="mt-2 text-sm text-slate-700">
        Waiting for live AQI to evaluate your situation…
      </p>
    );
  }
  return (
    <>
      <p className="mt-0.5 text-sm text-slate-700">{decision.headline}</p>
      <VerdictSummary decision={decision} />
      <RuleList rules={decision.rules} />
    </>
  );
}

/**
 * "Right now" verdict from the decision engine plus a transparent list of every rule that
 * fired and the live data behind it. Status is always conveyed by icon + text, not colour.
 */
export function DecisionPanel({ decision, dataAvailable = true }: DecisionPanelProps): JSX.Element {
  return (
    <section
      aria-labelledby="decision-heading"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <div className="flex items-center gap-2">
        <ListChecks className="h-4 w-4 text-slate-800" aria-hidden="true" />
        <h2 id="decision-heading" className="text-base font-semibold text-slate-900">
          Right now for your household
        </h2>
      </div>
      <DecisionBody decision={decision} dataAvailable={dataAvailable} />
    </section>
  );
}
