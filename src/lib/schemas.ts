import { z } from "zod";
import { INPUT_LIMITS } from "@/lib/constants";
import { getCategoryMetadata } from "@/lib/domain/naqi";
import { sanitizeUserText } from "@/lib/security/sanitize";

/** String that is length-capped, stripped of control characters, then required non-empty. */
function cleanText(maxChars: number) {
  return z
    .string()
    .max(maxChars)
    .transform((value) => sanitizeUserText(value, maxChars))
    .pipe(z.string().min(1));
}

export const personaIdSchema = z.enum([
  "family",
  "commuter",
  "senior",
  "student",
  "community",
  "outdoor_worker",
]);

export const commuteModeSchema = z.enum([
  "car",
  "two_wheeler",
  "transit",
  "auto_cab",
  "walk_cycle",
  "wfh",
]);

export const purifierStatusSchema = z.enum(["none", "hepa", "diy"]);

export const sensitivitySchema = z.enum(["none", "asthma", "elderly_child"]);

export const languagePreferenceSchema = z.enum(["en", "hi"]);

export const userProfileSchema = z.object({
  persona: personaIdSchema,
  commuteMode: commuteModeSchema,
  dailyDistanceKm: z.number().min(0).max(150),
  purifierStatus: purifierStatusSchema,
  sensitivity: sensitivitySchema,
  language: languagePreferenceSchema,
});

export const cpcbCategorySchema = z.enum([
  "Good",
  "Satisfactory",
  "Moderate",
  "Poor",
  "Very Poor",
  "Severe",
]);

export const aqiContextSchema = z
  .object({
    city: z.string().trim().min(1).max(120),
    state: z.string().trim().max(120).default(""),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    cpcbAqi: z.number().min(0).max(500),
    category: cpcbCategorySchema,
    dominantPollutant: z.string().trim().min(1).max(32),
    pm25: z.number().min(0).max(2000),
    pm10: z.number().min(0).max(3000),
    no2: z.number().min(0).max(2000).optional(),
    safestOutdoorWindow: z.string().trim().min(1).max(60),
    safeVentilationWindow: z.string().trim().min(1).max(60),
    peakSmogWindow: z.string().trim().min(1).max(60),
    crossVentilationAdvised: z.boolean(),
    fetchedAtIst: z.string().trim().min(1).max(80),
    /** Highest / lowest CPCB AQI over the next 6 forecast hours (drives the trend rule). */
    nextHoursMaxAqi: z.number().min(0).max(500).optional(),
    nextHoursMinAqi: z.number().min(0).max(500).optional(),
  })
  .refine((ctx) => getCategoryMetadata(ctx.cpcbAqi).category === ctx.category, {
    message: "category must match cpcbAqi",
    path: ["category"],
  });

export const recommendationsRequestSchema = z.object({
  aqiContext: aqiContextSchema,
  profile: userProfileSchema,
});

export const routineSlotSchema = z.object({
  period: z.enum(["Morning", "Afternoon", "Evening"]),
  timeWindow: z.string().min(1).max(80),
  actionTitle: z.string().min(1).max(140),
  guidance: z.string().min(1).max(500),
  maskAdvice: z.string().min(1).max(200),
  whyThisMatters: z.string().min(1).max(400),
});

export const iaqHackSchema = z.object({
  title: z.string().min(1).max(120),
  budgetTier: z.enum(["Zero Cost", "Low Cost (< ₹1,500)", "HEPA / Appliance"]),
  action: z.string().min(1).max(450),
  whyThisMatters: z.string().min(1).max(350),
});

export const sustainableAlternativeSchema = z.object({
  title: z.string().min(1).max(120),
  swapAction: z.string().min(1).max(400),
  whyThisMatters: z.string().min(1).max(350),
  estimatedImpactNote: z.string().min(1).max(200),
});

export const advisoryPlanSchema = z.object({
  headline: z.string().min(1).max(200),
  routine: z.array(routineSlotSchema).length(3),
  iaqStrategy: z.object({
    ventilationRule: z.string().min(1).max(350),
    keepSealedRule: z.string().min(1).max(350),
    hacks: z.array(iaqHackSchema).min(3).max(5),
  }),
  sustainableAlternatives: z.array(sustainableAlternativeSchema).min(2).max(4),
});

/** Which engine produced an answer: Gemini, decision rules (Gemini skipped), or fallback. */
export const engineSchema = z.enum(["gemini", "rules", "fallback"]);

export const recommendationsResponseSchema = z.object({
  engine: engineSchema,
  engineBadge: z.string().min(1).max(120),
  plan: advisoryPlanSchema,
});

export const chatMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: cleanText(INPUT_LIMITS.HISTORY_MESSAGE_MAX_CHARS),
});

export const chatRequestSchema = z.object({
  question: cleanText(INPUT_LIMITS.QUESTION_MAX_CHARS),
  history: z.array(chatMessageSchema).max(INPUT_LIMITS.HISTORY_MAX_TURNS).default([]),
  aqiContext: aqiContextSchema,
  profile: userProfileSchema,
});

export const chatResponseSchema = z.object({
  engine: engineSchema,
  engineBadge: z.string().min(1).max(120),
  answer: z.string().min(1).max(2500),
});

export type Engine = z.infer<typeof engineSchema>;
export type AqiContextInput = z.infer<typeof aqiContextSchema>;
export type AdvisoryPlan = z.infer<typeof advisoryPlanSchema>;
export type RecommendationsResponsePayload = z.infer<typeof recommendationsResponseSchema>;
export type ChatResponsePayload = z.infer<typeof chatResponseSchema>;
