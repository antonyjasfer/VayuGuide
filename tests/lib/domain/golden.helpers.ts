import { createHash } from "node:crypto";
import { generateFallbackAdvisoryPlan, generateFallbackChatAnswer } from "@/lib/domain/advisor";
import { evaluateDecisions } from "@/lib/domain/decisions";
import type { CpcbCategory, UserProfile } from "@/lib/domain/types";
import type { AqiContextInput } from "@/lib/schemas";
import { makeWindow, sampleAqiContext } from "../../fixtures";

export const PERSONAS = [
  "family",
  "commuter",
  "senior",
  "student",
  "community",
  "outdoor_worker",
] as const;
export const COMMUTES = ["car", "auto_cab", "two_wheeler", "transit", "walk_cycle", "wfh"] as const;
export const PURIFIERS = ["none", "hepa", "diy"] as const;
export const SENSITIVITIES = ["none", "asthma", "elderly_child"] as const;
export const LANGUAGES = ["en", "hi"] as const;
/** One AQI value inside every CPCB band, plus each band edge. */
export const AQI_SAMPLES: ReadonlyArray<readonly [number, CpcbCategory]> = [
  [30, "Good"],
  [50, "Good"],
  [85, "Satisfactory"],
  [100, "Satisfactory"],
  [150, "Moderate"],
  [200, "Moderate"],
  [250, "Poor"],
  [300, "Poor"],
  [350, "Very Poor"],
  [400, "Very Poor"],
  [450, "Severe"],
];
const QUESTIONS = [
  "can kids play outside",
  "best purifier hack",
  "metro commute",
  "hello",
  "walk now?",
];

/** SHA-256 of a JSON-serialised value, so large output sets can be pinned compactly. */
export function digest(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function ctxFor(
  cpcbAqi: number,
  category: CpcbCategory,
  crossVentilationAdvised: boolean,
): AqiContextInput {
  return { ...sampleAqiContext, cpcbAqi, category, crossVentilationAdvised };
}

/** Every rule-based plan and chat answer for the full persona × AQI × commute × purifier × language grid. */
export function advisorOutputs(persona: (typeof PERSONAS)[number]): unknown[] {
  const out: unknown[] = [];
  for (const [aqi, category] of AQI_SAMPLES)
    for (const commuteMode of COMMUTES)
      for (const purifierStatus of PURIFIERS)
        for (const language of LANGUAGES)
          for (const sensitivity of SENSITIVITIES) {
            const profile: UserProfile = {
              persona,
              commuteMode,
              purifierStatus,
              language,
              sensitivity,
              dailyDistanceKm: 14,
            };
            const ctx = ctxFor(aqi, category, aqi < 150);
            out.push(generateFallbackAdvisoryPlan(ctx, profile));
            for (const q of QUESTIONS) out.push(generateFallbackChatAnswer(q, ctx, profile));
          }
  return out;
}

/** Every decision result for persona × sensitivity × AQI × IST hour × forecast trend × ventilation flag. */
export function decisionOutputs(persona: (typeof PERSONAS)[number]): unknown[] {
  const out: unknown[] = [];
  for (const sensitivity of SENSITIVITIES)
    for (const [cpcbAqi, category] of AQI_SAMPLES)
      for (let hour = 0; hour < 24; hour += 1)
        for (const [max, min] of [
          [cpcbAqi, cpcbAqi],
          [cpcbAqi + 25, cpcbAqi],
          [cpcbAqi, cpcbAqi - 25],
        ] as const)
          for (const crossVentilationAdvised of [true, false])
            out.push(
              evaluateDecisions({
                cpcbAqi,
                category,
                pm25: 80,
                persona,
                sensitivity,
                currentHourIst: hour,
                nextHoursMaxAqi: max,
                nextHoursMinAqi: min,
                safestWindow: makeWindow(14, 16, 120, 60),
                peakWindow: makeWindow(20, 23, 300, 150),
                ventilationWindow: makeWindow(13, 15, 110, 55),
                crossVentilationAdvised,
              }),
            );
  return out;
}
