/**
 * Browser-side response validators built on `zod/mini` (tree-shakable, a fraction of full
 * zod's bundle). `satisfies` guarantees each schema's output fits the server type; it does
 * not catch a server type that grows (new enum member or field), so update both together.
 */
import * as z from "zod/mini";
import type { AqiSnapshot, GeocodeLocation } from "@/lib/domain/types";
import type { ChatResponsePayload, RecommendationsResponsePayload } from "@/lib/schemas";

const category = z.enum(["Good", "Satisfactory", "Moderate", "Poor", "Very Poor", "Severe"]);
const pollutantId = z.enum([
  "pm2_5",
  "pm10",
  "nitrogen_dioxide",
  "sulphur_dioxide",
  "carbon_monoxide",
  "ozone",
]);
const engine = z.enum(["gemini", "rules", "fallback"]);
const hour = z.number().check(z.int(), z.minimum(0), z.maximum(23));
const nullableNumber = z.nullable(z.number());

const timeWindow = z.object({
  startLabel: z.string(),
  endLabel: z.string(),
  startHourIst: hour,
  endHourIst: hour,
  avgAqi: z.number(),
  avgPm25: z.number(),
  reason: z.string(),
});

/** Validates /api/aqi responses. */
export const aqiSnapshotSchema = z.object({
  location: z.object({
    name: z.string(),
    state: z.string(),
    latitude: z.number(),
    longitude: z.number(),
  }),
  cpcbAqi: z.number(),
  category,
  dominantPollutant: z.string(),
  dominantPollutantId: pollutantId,
  subIndices: z.array(
    z.object({
      pollutant: pollutantId,
      label: z.string(),
      concentration: z.number(),
      unit: z.string(),
      subIndex: z.number(),
    }),
  ),
  readings: z.object({
    pm2_5: nullableNumber,
    pm10: nullableNumber,
    nitrogen_dioxide: nullableNumber,
    sulphur_dioxide: nullableNumber,
    carbon_monoxide: nullableNumber,
    ozone: nullableNumber,
    us_aqi: z.optional(nullableNumber),
    european_aqi: z.optional(nullableNumber),
  }),
  hourly: z.array(
    z.object({
      timeIso: z.string(),
      hourLabelIst: z.string(),
      hourIst: hour,
      pm2_5: z.number(),
      pm10: z.number(),
      cpcbAqi: z.number(),
      category,
      dataAvailable: z.optional(z.boolean()),
    }),
  ),
  windows: z.object({
    safestOutdoorWindow: timeWindow,
    safeVentilationWindow: timeWindow,
    peakSmogWindow: timeWindow,
    crossVentilationAdvised: z.boolean(),
  }),
  source: z.string(),
  fetchedAtIso: z.string(),
  fetchedAtIst: z.string(),
  dataAvailable: z.optional(z.boolean()),
}) satisfies z.ZodMiniType<AqiSnapshot>;

const geocodeLocation = z.object({
  id: z.number(),
  name: z.string(),
  state: z.string(),
  country: z.string(),
  latitude: z.number(),
  longitude: z.number(),
  displayName: z.string(),
}) satisfies z.ZodMiniType<GeocodeLocation>;

/** Validates /api/geocode responses. */
export const geocodeResponseSchema = z.object({ results: z.array(geocodeLocation) });

const text = z.string().check(z.minLength(1));

/** Validates /api/recommendations responses. */
export const recommendationsResponseClientSchema = z.object({
  engine,
  engineBadge: text,
  plan: z.object({
    headline: text,
    routine: z.array(
      z.object({
        period: z.enum(["Morning", "Afternoon", "Evening"]),
        timeWindow: text,
        actionTitle: text,
        guidance: text,
        maskAdvice: text,
        whyThisMatters: text,
      }),
    ),
    iaqStrategy: z.object({
      ventilationRule: text,
      keepSealedRule: text,
      hacks: z.array(
        z.object({
          title: text,
          budgetTier: z.enum(["Zero Cost", "Low Cost (< ₹1,500)", "HEPA / Appliance"]),
          action: text,
          whyThisMatters: text,
        }),
      ),
    }),
    sustainableAlternatives: z.array(
      z.object({
        title: text,
        swapAction: text,
        whyThisMatters: text,
        estimatedImpactNote: text,
      }),
    ),
  }),
}) satisfies z.ZodMiniType<RecommendationsResponsePayload>;

/** Validates /api/chat responses. */
export const chatResponseClientSchema = z.object({
  engine,
  engineBadge: text,
  answer: text,
}) satisfies z.ZodMiniType<ChatResponsePayload>;
