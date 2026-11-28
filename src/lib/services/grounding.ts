import { evaluateDecisions, type DecisionResult } from "@/lib/domain/decisions";
import { getIstHour } from "@/lib/domain/time";
import type { TimeWindow, UserProfile } from "@/lib/domain/types";
import type { AqiContextInput } from "@/lib/schemas";

const HOURS_PER_HALF_DAY = 12;
const CLOCK_LABEL = /(\d{1,2})\s*(AM|PM)/gi;

/**
 * Parses an IST window label such as "02 PM–04 PM" into 24-hour bounds.
 * @param label Window label produced by the forecast analysis.
 * @returns `[startHour, endHour]`, or undefined when the label has no two clock times.
 */
export function parseWindowHours(label: string): readonly [number, number] | undefined {
  const hours = [...label.matchAll(CLOCK_LABEL)].map((match) => {
    const hour = Number.parseInt(match[1] ?? "0", 10) % HOURS_PER_HALF_DAY;
    return (match[2] ?? "").toUpperCase() === "PM" ? hour + HOURS_PER_HALF_DAY : hour;
  });
  const [start, end] = hours;
  return start === undefined || end === undefined ? undefined : [start, end];
}

function windowFromLabel(label: string, fallback: readonly [number, number]): TimeWindow {
  const [startHourIst, endHourIst] = parseWindowHours(label) ?? fallback;
  const [startLabel = label, endLabel = label] = label.split(/[–-]/).map((part) => part.trim());
  return { startLabel, endLabel, startHourIst, endHourIst, avgAqi: 0, avgPm25: 0, reason: "" };
}

/**
 * Re-derives the decision-engine result on the server from the validated request context,
 * so prompts and rule answers never trust client-computed conclusions.
 * @param ctx Validated AQI context from the request body.
 * @param profile Validated household profile.
 * @param now Clock override for tests.
 */
export function decideFromContext(
  ctx: AqiContextInput,
  profile: UserProfile,
  now: Date = new Date(),
): DecisionResult {
  return evaluateDecisions({
    cpcbAqi: ctx.cpcbAqi,
    category: ctx.category,
    pm25: ctx.pm25,
    persona: profile.persona,
    sensitivity: profile.sensitivity,
    currentHourIst: getIstHour(now),
    nextHoursMaxAqi: ctx.nextHoursMaxAqi ?? ctx.cpcbAqi,
    nextHoursMinAqi: ctx.nextHoursMinAqi ?? ctx.cpcbAqi,
    safestWindow: windowFromLabel(ctx.safestOutdoorWindow, [14, 16]),
    peakWindow: windowFromLabel(ctx.peakSmogWindow, [19, 22]),
    ventilationWindow: windowFromLabel(ctx.safeVentilationWindow, [14, 16]),
    crossVentilationAdvised: ctx.crossVentilationAdvised,
  });
}
