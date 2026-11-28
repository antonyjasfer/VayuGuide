import { AQI_BAND, FORECAST } from "@/lib/constants";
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
const MASK_N95_GENERAL_AQI = 150;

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
  if (cpcbAqi > MASK_N95_GENERAL_AQI) return "n95";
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

/**
 * Applies VayuGuide's explicit decision rules — AQI band, sensitive groups, exertion,
 * time of day, outdoor-work necessity, forecast trend, mask grade and ventilation — and
 * returns the verdict together with every rule that fired and the data behind it.
 * Pure and deterministic: identical context always yields an identical result.
 * @param ctx Context produced by {@link buildDecisionContext}.
 */
export function evaluateDecisions(ctx: DecisionContext): DecisionResult {
  const rules: FiredRule[] = [];
  const aqiText = `CPCB AQI ${ctx.cpcbAqi} (${ctx.category})`;
  const isSensitive = isSensitiveHousehold(ctx.persona, ctx.sensitivity);

  let verdict = verdictForBands(ctx.cpcbAqi, GENERAL_BANDS);
  rules.push({
    id: "base-aqi",
    title: "Live AQI band",
    detail: `${VERDICT_COPY[verdict]} for the general population at this AQI.`,
    evidence: `${aqiText}; PM2.5 ${ctx.pm25} µg/m³`,
  });

  const sensitiveVerdict = verdictForBands(ctx.cpcbAqi, SENSITIVE_BANDS);
  if (isSensitive && sensitiveVerdict !== verdict) {
    verdict = sensitiveVerdict;
    rules.push({
      id: "sensitive-group",
      title: "Sensitive household",
      detail:
        "Children, seniors and people with asthma react at lower AQI, so thresholds shift one CPCB band.",
      evidence: `Persona ${ctx.persona}, sensitivity ${ctx.sensitivity}; ${aqiText}`,
    });
  }

  if (ctx.persona === "student" && ctx.cpcbAqi > AQI_BAND.SATISFACTORY_MAX) {
    verdict = shift(verdict, 1);
    rules.push({
      id: "exertion",
      title: "Heavy exertion",
      detail:
        "Running and sport raise breathing volume 6–10×, so workouts move indoors one level sooner.",
      evidence: `Student/athlete persona; ${aqiText} > ${AQI_BAND.SATISFACTORY_MAX}`,
    });
  }

  const hourText = `${formatHour(ctx.currentHourIst)} IST`;
  // "Peak" is relative to the day: on a clean day its dirtiest hours are still fine.
  const peakMatters = ctx.cpcbAqi > AQI_BAND.SATISFACTORY_MAX;
  if (
    peakMatters &&
    isHourWithin(ctx.currentHourIst, ctx.peakWindow.startHourIst, ctx.peakWindow.endHourIst)
  ) {
    verdict = shift(verdict, 1);
    rules.push({
      id: "time-of-day",
      title: "Peak-smog hour right now",
      detail:
        "Current hour is inside today's forecast peak-smog window, so advice is one level stricter.",
      evidence: `${hourText} within peak ${windowWithAqi(ctx.peakWindow)}`,
    });
  } else if (
    isHourWithin(ctx.currentHourIst, ctx.safestWindow.startHourIst, ctx.safestWindow.endHourIst)
  ) {
    const floor: Verdict = ctx.cpcbAqi > AQI_BAND.SATISFACTORY_MAX ? "caution" : "go";
    const relaxed = shift(verdict, -1, floor);
    if (relaxed !== verdict) {
      verdict = relaxed;
      rules.push({
        id: "time-of-day",
        title: "Cleanest hour of the day",
        detail:
          "Current hour is inside today's safest outdoor window, so advice relaxes one level.",
        evidence: `${hourText} within safest ${windowWithAqi(ctx.safestWindow)}`,
      });
    }
  }

  if (ctx.persona === "outdoor_worker" && ctx.cpcbAqi > AQI_BAND.SATISFACTORY_MAX) {
    if (verdict === "avoid") verdict = "limit";
    rules.push({
      id: "outdoor-worker",
      title: "Work cannot be skipped",
      detail:
        "Delivery, construction and street-vending shifts continue, so reduce dose instead: 10-minute indoor breaks every hour, hydrate, and swap heavy tasks into the safest window.",
      evidence: `Outdoor-worker persona; ${aqiText}; safest window ${windowLabel(ctx.safestWindow)}`,
    });
  }

  const trend = trendFor(ctx);
  if (trend === "rising") {
    rules.push({
      id: "forecast-trend",
      title: "Air is getting worse",
      detail: "Finish essential outdoor tasks now — the forecast worsens over the next hours.",
      evidence: `Next ${FORECAST.TREND_LOOKAHEAD_HOURS} h peak AQI ${ctx.nextHoursMaxAqi} vs now ${ctx.cpcbAqi}`,
    });
  } else if (trend === "falling") {
    rules.push({
      id: "forecast-trend",
      title: "Air is improving",
      detail: `Postpone non-urgent outdoor plans to ${windowLabel(ctx.safestWindow)}.`,
      evidence: `Next ${FORECAST.TREND_LOOKAHEAD_HOURS} h low AQI ${ctx.nextHoursMinAqi} vs now ${ctx.cpcbAqi}`,
    });
  }

  const maskLevel = maskLevelFor(ctx.cpcbAqi, isSensitive);
  rules.push({
    id: "mask-level",
    title: "Mask grade",
    detail: `${MASK_COPY[maskLevel]}.`,
    evidence: `${aqiText}${isSensitive ? "; sensitive household" : ""}`,
  });

  const ventilateNow =
    ctx.crossVentilationAdvised &&
    isHourWithin(
      ctx.currentHourIst,
      ctx.ventilationWindow.startHourIst,
      ctx.ventilationWindow.endHourIst,
    );
  rules.push({
    id: "ventilation-now",
    title: ventilateNow ? "Open windows now" : "Keep windows shut",
    detail: ventilateNow
      ? "Outdoor PM2.5 is at today's low: cross-ventilate for 20–30 minutes."
      : `Ventilate briefly during ${windowLabel(ctx.ventilationWindow)}${ctx.crossVentilationAdvised ? "" : " (10-minute purge only — PM2.5 stays high)"}.`,
    evidence: `${hourText}; clean window ${windowLabel(ctx.ventilationWindow)}${ctx.ventilationWindow.avgPm25 > 0 ? ` avg PM2.5 ${ctx.ventilationWindow.avgPm25} µg/m³` : ""}`,
  });

  return {
    outdoorVerdict: verdict,
    maskLevel,
    ventilateNow,
    isSensitive,
    trend,
    headline: `${VERDICT_COPY[verdict]} — ${aqiText} at ${hourText}`,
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
