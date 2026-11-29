import { z } from "zod";
import { INPUT_LIMITS } from "@/lib/constants";
import {
  BUDGET_TIERS,
  COMMUTE_MODES,
  CPCB_CATEGORIES,
  ENGINES,
  LANGUAGES,
  PERSONA_IDS,
  PURIFIER_STATUSES,
  ROUTINE_PERIODS,
  SENSITIVITIES,
} from "@/lib/domain/types";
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

const personaIdSchema = z.enum(PERSONA_IDS);

const commuteModeSchema = z.enum(COMMUTE_MODES);

const purifierStatusSchema = z.enum(PURIFIER_STATUSES);

const sensitivitySchema = z.enum(SENSITIVITIES);

const languagePreferenceSchema = z.enum(LANGUAGES);

/** Household profile accepted by the API. */
export const userProfileSchema = z.object({
  persona: personaIdSchema,
  commuteMode: commuteModeSchema,
  dailyDistanceKm: z.number().min(0).max(150),
  purifierStatus: purifierStatusSchema,
  sensitivity: sensitivitySchema,
  language: languagePreferenceSchema,
});

const cpcbCategorySchema = z.enum(CPCB_CATEGORIES);

/** Live AQI context the browser sends with advisory and chat requests (category must match the AQI). */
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
    /** Highest / lowest CPCB AQI over the next `FORECAST.TREND_LOOKAHEAD_HOURS` forecast hours (drives the trend rule). */
    nextHoursMaxAqi: z.number().min(0).max(500).optional(),
    nextHoursMinAqi: z.number().min(0).max(500).optional(),
  })
  .refine((ctx) => getCategoryMetadata(ctx.cpcbAqi).category === ctx.category, {
    message: "category must match cpcbAqi",
    path: ["category"],
  });

/** Body of `POST /api/recommendations`. */
export const recommendationsRequestSchema = z.object({
  aqiContext: aqiContextSchema,
  profile: userProfileSchema,
});

const routineSlotSchema = z.object({
  period: z.enum(ROUTINE_PERIODS),
  timeWindow: z.string().min(1).max(80),
  actionTitle: z.string().min(1).max(140),
  guidance: z.string().min(1).max(500),
  maskAdvice: z.string().min(1).max(200),
  whyThisMatters: z.string().min(1).max(400),
});

const iaqHackSchema = z.object({
  title: z.string().min(1).max(120),
  budgetTier: z.enum(BUDGET_TIERS),
  action: z.string().min(1).max(450),
  whyThisMatters: z.string().min(1).max(350),
});

const sustainableAlternativeSchema = z.object({
  title: z.string().min(1).max(120),
  swapAction: z.string().min(1).max(400),
  whyThisMatters: z.string().min(1).max(350),
  estimatedImpactNote: z.string().min(1).max(200),
});

/** Structured advisory plan (also sent to Gemini as the response schema). */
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
const engineSchema = z.enum(ENGINES);

/** Response of `POST /api/recommendations`. */
export const recommendationsResponseSchema = z.object({
  engine: engineSchema,
  engineBadge: z.string().min(1).max(120),
  plan: advisoryPlanSchema,
});

const chatMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: cleanText(INPUT_LIMITS.HISTORY_MESSAGE_MAX_CHARS),
});

/** Body of `POST /api/chat` (question and history are sanitised). */
export const chatRequestSchema = z.object({
  question: cleanText(INPUT_LIMITS.QUESTION_MAX_CHARS),
  history: z.array(chatMessageSchema).max(INPUT_LIMITS.HISTORY_MAX_TURNS).default([]),
  aqiContext: aqiContextSchema,
  profile: userProfileSchema,
});

/** Response of `POST /api/chat`. */
export const chatResponseSchema = z.object({
  engine: engineSchema,
  engineBadge: z.string().min(1).max(120),
  answer: z.string().min(1).max(2500),
});

/** Type of {@link aqiContextSchema}. */
export type AqiContextInput = z.infer<typeof aqiContextSchema>;
/** Type of {@link advisoryPlanSchema}. */
export type AdvisoryPlan = z.infer<typeof advisoryPlanSchema>;
/** Type of {@link recommendationsResponseSchema}. */
export type RecommendationsResponsePayload = z.infer<typeof recommendationsResponseSchema>;
/** Type of {@link chatResponseSchema}. */
export type ChatResponsePayload = z.infer<typeof chatResponseSchema>;
