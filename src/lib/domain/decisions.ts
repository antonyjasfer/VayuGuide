import { ADVICE_THRESHOLDS, AQI_BAND, FORECAST } from "@/lib/constants";
import { getIstHour } from "./time";
import type {
  AqiSnapshot,
  CpcbCategory,
  PersonaId,
  RespiratorySensitivity,
  TimeWindow,
  UserProfile,
} from "./types";

/** Outdoor-activity verdict, from least to most restrictive. */
export type Verdict = "go" | "caution" | "limit" | "avoid";
/** Respiratory protection recommended for outdoor time. */
export type MaskLevel = "none" | "surgical" | "n95" | "n99";
/** Direction of the AQI over the next few forecast hours. */
export type Trend = "rising" | "falling" | "steady";
/** Stable identifiers for every rule, so UI, tests and prompts can reference them. */
export type RuleId =
  | "base-aqi"
  | "sensitive-group"
  | "exertion"
  | "time-of-day"
  | "outdoor-worker"
  | "forecast-trend"
  | "mask-level"
  | "ventilation-now";

/** Everything the rules look at — all derived from live data and the user's profile. */
export interface DecisionContext {
  readonly cpcbAqi: number;
  readonly category: CpcbCategory;
  readonly pm25: number;
  readonly persona: PersonaId;
  readonly sensitivity: RespiratorySensitivity;
  readonly currentHourIst: number;
  readonly nextHoursMaxAqi: number;
  readonly nextHoursMinAqi: number;
  readonly safestWindow: TimeWindow;
  readonly peakWindow: TimeWindow;
  readonly ventilationWindow: TimeWindow;
  readonly crossVentilationAdvised: boolean;
}

/** One rule that influenced the result, with the data that triggered it. */
export interface FiredRule {
  readonly id: RuleId;
  readonly title: string;
  readonly detail: string;
  readonly evidence: string;
}

/** Final, explainable recommendation. */
export interface DecisionResult {
  readonly outdoorVerdict: Verdict;
  readonly maskLevel: MaskLevel;
  readonly ventilateNow: boolean;
  readonly isSensitive: boolean;
  readonly trend: Trend;
  readonly headline: string;
  readonly rules: readonly FiredRule[];
}

const VERDICTS: readonly Verdict[] = ["go", "caution", "limit", "avoid"];

/** Human copy per verdict, reused by the UI and the chat answers. */
export const VERDICT_COPY: Readonly<Record<Verdict, string>> = {
  go: "Go ahead outdoors",
  caution: "Outdoors with caution",
  limit: "Limit outdoor time",
  avoid: "Avoid going outdoors",
};

/** Human copy per mask level. */
export const MASK_COPY: Readonly<Record<MaskLevel, string>> = {
  none: "No mask needed",
  surgical: "Surgical/cloth mask near traffic",
  n95: "Fitted N95 mask outdoors",
  n99: "Fit-tested N99 respirator outdoors",
};

const SENSITIVE_PERSONAS: ReadonlySet<PersonaId> = new Set(["senior", "family"]);

function shift(verdict: Verdict, steps: number, floor: Verdict = "go"): Verdict {
  const min = VERDICTS.indexOf(floor);
  const index = Math.min(VERDICTS.length - 1, Math.max(min, VERDICTS.indexOf(verdict) + steps));
  return VERDICTS[index] ?? verdict;
}

function verdictForBands(aqi: number, bands: readonly [number, number, number]): Verdict {
  const [goMax, cautionMax, limitMax] = bands;
  if (aqi <= goMax) return "go";
  if (aqi <= cautionMax) return "caution";
  if (aqi <= limitMax) return "limit";
  return "avoid";
}

const GENERAL_BANDS = [
  AQI_BAND.SATISFACTORY_MAX,
  AQI_BAND.MODERATE_MAX,
  AQI_BAND.POOR_MAX,
] as const;
const SENSITIVE_BANDS = [
  AQI_BAND.GOOD_MAX,
  AQI_BAND.SATISFACTORY_MAX,
  AQI_BAND.MODERATE_MAX,
] as const;

/**
 * True when `hour` falls in the half-open IST window [start, end), wrapping past midnight.
 * @param hour IST hour 0–23.
 * @param start Window start hour.
 * @param end Window end hour (exclusive).
 */
export function isHourWithin(hour: number, start: number, end: number): boolean {
  if (start === end) return false;
  return start < end ? hour >= start && hour < end : hour >= start || hour < end;
}

function formatHour(hour: number): string {
  const suffix = hour < 12 ? "AM" : "PM";
  const twelve = hour % 12 === 0 ? 12 : hour % 12;
  return `${twelve} ${suffix}`;
}

function windowLabel(w: TimeWindow): string {
  return `${w.startLabel}–${w.endLabel}`;
}

/** Window label plus its average AQI when known (server-side contexts only carry hours). */
function windowWithAqi(w: TimeWindow): string {
  return w.avgAqi > 0 ? `${windowLabel(w)} (avg AQI ${w.avgAqi})` : windowLabel(w);
}

/**
 * The single mask rule shared by the decision panel, the rule-based plan and the chat:
 * N99 above AQI 300, N95 above 150 (or above 100 for sensitive households), surgical above
 * 100 (or above 50 when sensitive), otherwise none.
 * @param cpcbAqi Current CPCB AQI.
 * @param isSensitive Whether the household counts as a sensitive group.
 */
export function maskLevelFor(cpcbAqi: number, isSensitive: boolean): MaskLevel {
  if (cpcbAqi > AQI_BAND.POOR_MAX) return "n99";
  if (cpcbAqi > ADVICE_THRESHOLDS.N95_GENERAL_AQI) return "n95";
  if (cpcbAqi > AQI_BAND.SATISFACTORY_MAX) return isSensitive ? "n95" : "surgical";
  if (cpcbAqi > AQI_BAND.GOOD_MAX && isSensitive) return "surgical";
  return "none";
}

/**
 * Children (family persona), seniors and anyone with asthma or elderly/child sensitivity
 * are treated as a sensitive group.
 * @param persona Household persona.
 * @param sensitivity Declared respiratory sensitivity.
 */
export function isSensitiveHousehold(
  persona: PersonaId,
  sensitivity: RespiratorySensitivity,
): boolean {
  return SENSITIVE_PERSONAS.has(persona) || sensitivity !== "none";
}

function trendFor(ctx: DecisionContext): Trend {
  if (ctx.nextHoursMaxAqi - ctx.cpcbAqi >= FORECAST.TREND_THRESHOLD_AQI) return "rising";
  if (ctx.cpcbAqi - ctx.nextHoursMinAqi >= FORECAST.TREND_THRESHOLD_AQI) return "falling";
  return "steady";
}

/** Values every rule reads, computed once per evaluation. */
interface RuleFacts {
  readonly ctx: DecisionContext;
  readonly aqiText: string;
  readonly hourText: string;
  readonly isSensitive: boolean;
  readonly aboveSatisfactory: boolean;
}

/** A verdict-adjusting rule: returns the new verdict plus the rule card, or null if it did not fire. */
type VerdictRule = (
  verdict: Verdict,
  facts: RuleFacts,
) => { verdict: Verdict; rule: FiredRule } | null;

const sensitiveGroupRule: VerdictRule = (verdict, { ctx, aqiText, isSensitive }) => {
  const sensitiveVerdict = verdictForBands(ctx.cpcbAqi, SENSITIVE_BANDS);
  if (!isSensitive || sensitiveVerdict === verdict) return null;
  return {
    verdict: sensitiveVerdict,
    rule: {
      id: "sensitive-group",
      title: "Sensitive household",
      detail:
        "Children, seniors and people with asthma react at lower AQI, so thresholds shift one CPCB band.",
      evidence: `Persona ${ctx.persona}, sensitivity ${ctx.sensitivity}; ${aqiText}`,
    },
  };
};

const exertionRule: VerdictRule = (verdict, { ctx, aqiText, aboveSatisfactory }) => {
  if (ctx.persona !== "student" || !aboveSatisfactory) return null;
  return {
    verdict: shift(verdict, 1),
    rule: {
      id: "exertion",
      title: "Heavy exertion",
      detail:
        "Running and sport raise breathing volume 6–10×, so workouts move indoors one level sooner.",
      evidence: `Student/athlete persona; ${aqiText} > ${AQI_BAND.SATISFACTORY_MAX}`,
    },
  };
};

const timeOfDayRule: VerdictRule = (verdict, { ctx, hourText, aboveSatisfactory }) => {
  const hour = ctx.currentHourIst;
  // "Peak" is relative to the day: on a clean day its dirtiest hours are still fine.
  if (
    aboveSatisfactory &&
    isHourWithin(hour, ctx.peakWindow.startHourIst, ctx.peakWindow.endHourIst)
  ) {
    return {
      verdict: shift(verdict, 1),
      rule: {
        id: "time-of-day",
        title: "Peak-smog hour right now",
        detail:
          "Current hour is inside today's forecast peak-smog window, so advice is one level stricter.",
        evidence: `${hourText} within peak ${windowWithAqi(ctx.peakWindow)}`,
      },
    };
  }
  if (!isHourWithin(hour, ctx.safestWindow.startHourIst, ctx.safestWindow.endHourIst)) return null;
  const relaxed = shift(verdict, -1, aboveSatisfactory ? "caution" : "go");
  if (relaxed === verdict) return null;
  return {
    verdict: relaxed,
    rule: {
      id: "time-of-day",
      title: "Cleanest hour of the day",
      detail: "Current hour is inside today's safest outdoor window, so advice relaxes one level.",
      evidence: `${hourText} within safest ${windowWithAqi(ctx.safestWindow)}`,
    },
  };
};

const outdoorWorkerRule: VerdictRule = (verdict, { ctx, aqiText, aboveSatisfactory }) => {
  if (ctx.persona !== "outdoor_worker" || !aboveSatisfactory) return null;
  return {
    verdict: verdict === "avoid" ? "limit" : verdict,
    rule: {
      id: "outdoor-worker",
      title: "Work cannot be skipped",
      detail:
        "Delivery, construction and street-vending shifts continue, so reduce dose instead: 10-minute indoor breaks every hour, hydrate, and swap heavy tasks into the safest window.",
      evidence: `Outdoor-worker persona; ${aqiText}; safest window ${windowLabel(ctx.safestWindow)}`,
    },
  };
};

/** Verdict-adjusting rules, applied in this exact order after the base AQI band. */
const VERDICT_RULES: readonly VerdictRule[] = [
  sensitiveGroupRule,
  exertionRule,
  timeOfDayRule,
  outdoorWorkerRule,
];

function trendRule(trend: Trend, { ctx }: RuleFacts): FiredRule | null {
  const lookahead = FORECAST.TREND_LOOKAHEAD_HOURS;
  if (trend === "rising") {
    return {
      id: "forecast-trend",
      title: "Air is getting worse",
      detail: "Finish essential outdoor tasks now — the forecast worsens over the next hours.",
      evidence: `Next ${lookahead} h peak AQI ${ctx.nextHoursMaxAqi} vs now ${ctx.cpcbAqi}`,
    };
  }
  if (trend === "falling") {
    return {
      id: "forecast-trend",
      title: "Air is improving",
      detail: `Postpone non-urgent outdoor plans to ${windowLabel(ctx.safestWindow)}.`,
      evidence: `Next ${lookahead} h low AQI ${ctx.nextHoursMinAqi} vs now ${ctx.cpcbAqi}`,
    };
  }
  return null;
}

function maskRule(maskLevel: MaskLevel, { aqiText, isSensitive }: RuleFacts): FiredRule {
  return {
    id: "mask-level",
    title: "Mask grade",
    detail: `${MASK_COPY[maskLevel]}.`,
    evidence: `${aqiText}${isSensitive ? "; sensitive household" : ""}`,
  };
}

function ventilationRule(ventilateNow: boolean, { ctx, hourText }: RuleFacts): FiredRule {
  const window = windowLabel(ctx.ventilationWindow);
  const purgeNote = ctx.crossVentilationAdvised ? "" : " (10-minute purge only — PM2.5 stays high)";
  const pm25Note =
    ctx.ventilationWindow.avgPm25 > 0 ? ` avg PM2.5 ${ctx.ventilationWindow.avgPm25} µg/m³` : "";
  return {
    id: "ventilation-now",
    title: ventilateNow ? "Open windows now" : "Keep windows shut",
    detail: ventilateNow
      ? "Outdoor PM2.5 is at today's low: cross-ventilate for 20–30 minutes."
      : `Ventilate briefly during ${window}${purgeNote}.`,
    evidence: `${hourText}; clean window ${window}${pm25Note}`,
  };
}

function shouldVentilateNow(ctx: DecisionContext): boolean {
  const { startHourIst, endHourIst } = ctx.ventilationWindow;
  return ctx.crossVentilationAdvised && isHourWithin(ctx.currentHourIst, startHourIst, endHourIst);
}

/**
 * Applies VayuGuide's explicit decision rules — AQI band, sensitive groups, exertion,
 * time of day, outdoor-work necessity, forecast trend, mask grade and ventilation — and
 * returns the verdict together with every rule that fired and the data behind it.
 * Pure and deterministic: identical context always yields an identical result.
 * @param ctx Context produced by {@link buildDecisionContext}.
 */
export function evaluateDecisions(ctx: DecisionContext): DecisionResult {
  const isSensitive = isSensitiveHousehold(ctx.persona, ctx.sensitivity);
  const facts: RuleFacts = {
    ctx,
    aqiText: `CPCB AQI ${ctx.cpcbAqi} (${ctx.category})`,
    hourText: `${formatHour(ctx.currentHourIst)} IST`,
    isSensitive,
    aboveSatisfactory: ctx.cpcbAqi > AQI_BAND.SATISFACTORY_MAX,
  };

  let verdict = verdictForBands(ctx.cpcbAqi, GENERAL_BANDS);
  const rules: FiredRule[] = [
    {
      id: "base-aqi",
      title: "Live AQI band",
      detail: `${VERDICT_COPY[verdict]} for the general population at this AQI.`,
      evidence: `${facts.aqiText}; PM2.5 ${ctx.pm25} µg/m³`,
    },
  ];
  for (const applyRule of VERDICT_RULES) {
    const outcome = applyRule(verdict, facts);
    if (outcome) {
      verdict = outcome.verdict;
      rules.push(outcome.rule);
    }
  }

  const trend = trendFor(ctx);
  const trendCard = trendRule(trend, facts);
  if (trendCard) rules.push(trendCard);
  const maskLevel = maskLevelFor(ctx.cpcbAqi, isSensitive);
  const ventilateNow = shouldVentilateNow(ctx);
  rules.push(maskRule(maskLevel, facts), ventilationRule(ventilateNow, facts));

  return {
    outdoorVerdict: verdict,
    maskLevel,
    ventilateNow,
    isSensitive,
    trend,
    headline: `${VERDICT_COPY[verdict]} — ${facts.aqiText} at ${facts.hourText}`,
    rules,
  };
}

/**
 * Builds a {@link DecisionContext} from a live AQI snapshot and profile.
 * The forecast look-ahead covers the next few hourly points (the snapshot starts at "now").
 * @param aqi Live snapshot.
 * @param profile Household profile.
 * @param now Moment to evaluate (defaults to the current time).
 */
export function buildDecisionContext(
  aqi: AqiSnapshot,
  profile: UserProfile,
  now: Date = new Date(),
): DecisionContext {
  const lookahead = aqi.hourly
    .slice(0, FORECAST.TREND_LOOKAHEAD_HOURS)
    .filter((point) => point.dataAvailable !== false)
    .map((point) => point.cpcbAqi);
  const values = lookahead.length > 0 ? lookahead : [aqi.cpcbAqi];
  return {
    cpcbAqi: aqi.cpcbAqi,
    category: aqi.category,
    pm25: Number((aqi.readings.pm2_5 ?? 0).toFixed(1)),
    persona: profile.persona,
    sensitivity: profile.sensitivity,
    currentHourIst: getIstHour(now),
    nextHoursMaxAqi: Math.max(...values),
    nextHoursMinAqi: Math.min(...values),
    safestWindow: aqi.windows.safestOutdoorWindow,
    peakWindow: aqi.windows.peakSmogWindow,
    ventilationWindow: aqi.windows.safeVentilationWindow,
    crossVentilationAdvised: aqi.windows.crossVentilationAdvised,
  };
}
