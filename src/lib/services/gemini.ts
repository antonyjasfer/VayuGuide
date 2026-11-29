import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { AQI_BAND, GEMINI, INPUT_LIMITS, NETWORK } from "@/lib/constants";
import { generateFallbackAdvisoryPlan, generateFallbackChatAnswer } from "@/lib/domain/advisor";
import { MASK_COPY, VERDICT_COPY, type DecisionResult } from "@/lib/domain/decisions";
import type { UserProfile } from "@/lib/domain/types";
import { getServerEnv, type ServerEnv } from "@/lib/env";
import { logEvent } from "@/lib/log";
import {
  advisoryPlanSchema,
  type AqiContextInput,
  type ChatResponsePayload,
  type RecommendationsResponsePayload,
} from "@/lib/schemas";
import { sanitizeMultilineText, sanitizeUserText } from "@/lib/security/sanitize";
import { decideFromContext } from "./grounding";
import { buildAdvisoryPrompt, buildChatPrompt, PROMPT_CANARY, type PromptTurn } from "./prompts";

const BADGE = {
  fallback: "Live AQI + Rule-Based Engine (Fallback)",
  rules: "Live AQI + Decision Rules (AI not needed)",
  defaultGemini: "Live AQI + Gemini 2.5 Flash",
} as const;

/** JSON-Schema keywords Gemini's `responseJsonSchema` accepts; everything else is dropped. */
const GEMINI_SCHEMA_KEYS: ReadonlySet<string> = new Set([
  "type",
  "properties",
  "required",
  "items",
  "enum",
  "minItems",
  "maxItems",
  "minimum",
  "maximum",
  "description",
  "anyOf",
]);

/**
 * Reduces a JSON Schema to the keyword subset Gemini structured output supports, so the
 * request is accepted while zod still enforces the full contract afterwards.
 * @param schema JSON Schema (e.g. from `z.toJSONSchema`).
 */
export function toGeminiSchema(schema: unknown): unknown {
  if (Array.isArray(schema)) return schema.map(toGeminiSchema);
  if (typeof schema !== "object" || schema === null) return schema;
  const entries = Object.entries(schema)
    .filter(([key]) => GEMINI_SCHEMA_KEYS.has(key))
    .map(([key, value]) => {
      if (key === "properties" && typeof value === "object" && value !== null) {
        return [
          key,
          Object.fromEntries(Object.entries(value).map(([k, v]) => [k, toGeminiSchema(v)])),
        ];
      }
      return [key, key === "enum" || key === "required" ? value : toGeminiSchema(value)];
    });
  return Object.fromEntries(entries);
}

const ADVISORY_RESPONSE_SCHEMA = toGeminiSchema(z.toJSONSchema(advisoryPlanSchema));

const gatewayResponseSchema = z.object({
  choices: z
    .array(
      z.object({ message: z.object({ content: z.string().nullable().optional() }).optional() }),
    )
    .optional(),
});

interface ModelRequest {
  readonly systemInstruction: string;
  readonly turns: readonly PromptTurn[];
  readonly temperature: number;
  readonly maxOutputTokens: number;
  readonly json: boolean;
}

/** Only a rejected request shape (HTTP 400 / INVALID_ARGUMENT) can be fixed by dropping the schema. */
const SCHEMA_REJECTION = /\b400\b|INVALID_ARGUMENT|schema/i;

function isSchemaRejection(error: unknown): boolean {
  return error instanceof Error && SCHEMA_REJECTION.test(error.message);
}

function isTimeout(error: unknown): boolean {
  return error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
}

async function callGateway(
  env: ServerEnv,
  baseUrl: string,
  apiKey: string,
  req: ModelRequest,
): Promise<string> {
  const endpoint = new URL(`${baseUrl}/chat/completions`);
  if (endpoint.protocol !== "https:") {
    throw new Error("Blocked non-HTTPS AI gateway URL.");
  }
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: env.geminiModel,
      messages: [
        { role: "system", content: req.systemInstruction },
        ...req.turns.map((t) => ({
          role: t.role === "model" ? "assistant" : "user",
          content: t.text,
        })),
      ],
      temperature: req.temperature,
      max_tokens: req.maxOutputTokens,
      ...(req.json ? { response_format: { type: "json_object" } } : {}),
    }),
    signal: AbortSignal.timeout(NETWORK.GATEWAY_TIMEOUT_MS),
    cache: "no-store",
    // Never forward the bearer key to a redirect target.
    redirect: "error",
  });
  if (!response.ok) {
    throw new Error(`Gateway returned ${response.status}`);
  }
  const parsed = gatewayResponseSchema.safeParse(await response.json());
  if (!parsed.success) {
    throw new Error("Unexpected gateway response format");
  }
  return parsed.data.choices?.[0]?.message?.content ?? "";
}

async function callSdk(
  env: ServerEnv,
  apiKey: string,
  req: ModelRequest,
  withSchema: boolean,
): Promise<string> {
  const ai = new GoogleGenAI({ apiKey });
  const response = await ai.models.generateContent({
    model: env.geminiModel,
    contents:
      req.turns.length === 1 && req.json
        ? (req.turns[0]?.text ?? "")
        : req.turns.map((t) => ({ role: t.role, parts: [{ text: t.text }] })),
    config: {
      systemInstruction: req.systemInstruction,
      temperature: req.temperature,
      maxOutputTokens: req.maxOutputTokens,
      abortSignal: AbortSignal.timeout(NETWORK.GEMINI_TIMEOUT_MS),
      // Flash models can skip "thinking", which keeps latency and token cost low here.
      ...(env.geminiModel.includes("flash") ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
      ...(req.json ? { responseMimeType: "application/json" } : {}),
      ...(req.json && withSchema ? { responseJsonSchema: ADVISORY_RESPONSE_SCHEMA } : {}),
    },
  });
  return response.text ?? "";
}

/**
 * Sends one request to Gemini (official SDK) or the configured HTTPS gateway. If the API
 * rejects the structured-output schema (HTTP 400), it retries once without it; quota, auth
 * and availability errors are not retried. Zod validates the output either way.
 */
async function callModel(env: ServerEnv, apiKey: string, req: ModelRequest): Promise<string> {
  if (env.aiBaseUrl) {
    return callGateway(env, env.aiBaseUrl, apiKey, req);
  }
  try {
    return await callSdk(env, apiKey, req, true);
  } catch (error) {
    if (!req.json || isTimeout(error) || !isSchemaRejection(error)) throw error;
    return callSdk(env, apiKey, req, false);
  }
}

/** Why a Gemini call fell back to the rule engine (logged; never shown to users). */
type FallbackReason = "timeout" | "model_error" | "invalid_output" | "empty_output" | "canary";

function fallbackReason(error: unknown): FallbackReason {
  return isTimeout(error) ? "timeout" : "model_error";
}

function logAiFallback(route: string, reason: FallbackReason, env: ServerEnv): void {
  logEvent("warn", "ai_fallback", { route, reason, model: env.geminiModel });
}

function geminiBadge(env: ServerEnv): string {
  return env.geminiModel === GEMINI.DEFAULT_MODEL && !env.aiBaseUrl
    ? BADGE.defaultGemini
    : `Live AQI + ${env.geminiModel}`;
}

function stripCodeFences(raw: string): string {
  return raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
}

function parsePlan(raw: string): RecommendationsResponsePayload["plan"] | undefined {
  try {
    const parsed = advisoryPlanSchema.safeParse(JSON.parse(stripCodeFences(raw)));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Generates a personalised advisory plan. Order of preference:
 * 1. no key configured → deterministic plan (`engine: "fallback"`);
 * 2. clean air (AQI ≤ 50) → deterministic plan, Gemini skipped (`engine: "rules"`);
 * 3. Gemini with schema-constrained JSON, grounded in live data and the decision engine; on a
 *    timeout, invalid output or a leaked prompt canary → deterministic plan (`engine: "fallback"`).
 * @param aqi Validated live AQI context.
 * @param profile Validated household profile.
 */
export async function generateRecommendations(
  aqi: AqiContextInput,
  profile: UserProfile,
): Promise<RecommendationsResponsePayload> {
  const fallback = (engine: "rules" | "fallback"): RecommendationsResponsePayload => ({
    engine,
    engineBadge: BADGE[engine],
    plan: generateFallbackAdvisoryPlan(aqi, profile),
  });

  const env = getServerEnv();
  if (!env.geminiApiKey) return fallback("fallback");
  if (aqi.cpcbAqi <= AQI_BAND.GOOD_MAX) return fallback("rules");

  const decision = decideFromContext(aqi, profile);
  const { systemInstruction, userPrompt } = buildAdvisoryPrompt(aqi, profile, decision);
  try {
    const raw = await callModel(env, env.geminiApiKey, {
      systemInstruction,
      turns: [{ role: "user", text: userPrompt }],
      temperature: GEMINI.ADVISORY_TEMPERATURE,
      maxOutputTokens: GEMINI.ADVISORY_MAX_OUTPUT_TOKENS,
      json: true,
    });
    const leaked = raw.includes(PROMPT_CANARY);
    const plan = leaked ? undefined : parsePlan(raw);
    if (plan) return { engine: "gemini", engineBadge: geminiBadge(env), plan };
    logAiFallback("recommendations", leaked ? "canary" : "invalid_output", env);
    return fallback("fallback");
  } catch (error) {
    logAiFallback("recommendations", fallbackReason(error), env);
    return fallback("fallback");
  }
}

const MASK_INTENT = /\b(mask|n95|n99|respirator)\b/i;
const NOW_INTENT = /\b(right now|now)\b/i;
const OUTDOOR_INTENT = /\b(safe|ok|okay|go out|outside|outdoors)\b/i;
const CLOCK_TIME = /\d\s*(am|pm)\b/i;

/**
 * Answers simple "mask?" / "safe right now?" questions straight from the decision engine.
 * Returns undefined when the question needs open-ended reasoning, mentions a clock time, or the profile language is not English.
 */
function answerFromRules(
  question: string,
  aqi: AqiContextInput,
  profile: UserProfile,
  decision: DecisionResult,
): string | undefined {
  if (profile.language !== "en" || CLOCK_TIME.test(question)) return undefined;
  const aqiText = `CPCB AQI in ${aqi.city} is ${aqi.cpcbAqi} (${aqi.category}, PM2.5 ${aqi.pm25} µg/m³)`;
  if (MASK_INTENT.test(question)) {
    return `${MASK_COPY[decision.maskLevel]}. ${aqiText}${decision.isSensitive ? ", and your household counts as sensitive" : ""}. Outdoor verdict: ${VERDICT_COPY[decision.outdoorVerdict]}.`;
  }
  if (NOW_INTENT.test(question) && OUTDOOR_INTENT.test(question)) {
    const reasons = decision.rules
      .filter((rule) => rule.id !== "mask-level" && rule.id !== "ventilation-now")
      .map((rule) => `${rule.title}: ${rule.detail}`)
      .join(" ");
    return `${decision.headline}. ${aqiText}. ${reasons} Mask: ${MASK_COPY[decision.maskLevel]}. Safest window today: ${aqi.safestOutdoorWindow}.`;
  }
  return undefined;
}

/**
 * Answers an air-quality question grounded in live telemetry and the profile. Simple
 * mask / "safe now" questions are answered by the decision rules without Gemini; others go
 * to Gemini with delimited, sanitised user text; failures fall back to rule-based answers.
 * @param question Validated question.
 * @param history Prior turns (untrusted, sanitised before use).
 * @param aqi Validated live AQI context.
 * @param profile Validated household profile.
 */
export async function generateChatReply(
  question: string,
  history: ReadonlyArray<{ role: "user" | "assistant"; content: string }>,
  aqi: AqiContextInput,
  profile: UserProfile,
): Promise<ChatResponsePayload> {
  const safeQuestion = sanitizeUserText(question, INPUT_LIMITS.QUESTION_MAX_CHARS);
  const decision = decideFromContext(aqi, profile);
  const fallback = (): ChatResponsePayload => ({
    engine: "fallback",
    engineBadge: BADGE.fallback,
    answer: generateFallbackChatAnswer(safeQuestion, aqi, profile),
  });

  const ruleAnswer = answerFromRules(safeQuestion, aqi, profile, decision);
  if (ruleAnswer) {
    return { engine: "rules", engineBadge: BADGE.rules, answer: ruleAnswer };
  }

  const env = getServerEnv();
  if (!env.geminiApiKey) return fallback();

  const { systemInstruction, turns } = buildChatPrompt(
    safeQuestion,
    history,
    aqi,
    profile,
    decision,
  );
  try {
    const raw = await callModel(env, env.geminiApiKey, {
      systemInstruction,
      turns,
      temperature: GEMINI.CHAT_TEMPERATURE,
      maxOutputTokens: GEMINI.CHAT_MAX_OUTPUT_TOKENS,
      json: false,
    });
    const answer = sanitizeMultilineText(raw, INPUT_LIMITS.ANSWER_MAX_CHARS);
    if (!answer || answer.includes(PROMPT_CANARY)) {
      logAiFallback("chat", answer ? "canary" : "empty_output", env);
      return fallback();
    }
    return { engine: "gemini", engineBadge: geminiBadge(env), answer };
  } catch (error) {
    logAiFallback("chat", fallbackReason(error), env);
    return fallback();
  }
}
