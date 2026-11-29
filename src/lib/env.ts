import { z } from "zod";
import { GEMINI } from "@/lib/constants";
import { logEvent } from "@/lib/log";

const serverEnvSchema = z.object({
  GEMINI_API_KEY: z
    .string()
    .trim()
    .optional()
    .transform((val) => (val && val.length > 0 ? val : undefined)),
  GEMINI_MODEL: z
    .string()
    .trim()
    .optional()
    .transform((val) => (val && val.length > 0 ? val : GEMINI.DEFAULT_MODEL)),
  AI_BASE_URL: z
    .string()
    .trim()
    .optional()
    .transform((val) => (val && val.length > 0 ? val.replace(/\/+$/, "") : undefined))
    .refine((val) => val === undefined || val.startsWith("https://"), {
      message: "AI_BASE_URL must use HTTPS",
    }),
});

/** Validated server-only configuration. */
export interface ServerEnv {
  readonly geminiApiKey: string | undefined;
  readonly geminiModel: string;
  readonly aiBaseUrl: string | undefined;
}

/**
 * Reads and validates server-only environment variables. An invalid configuration (for example
 * a non-HTTPS `AI_BASE_URL`) falls back to rules-only mode with no key, which is logged.
 * Never call from client components; throws if invoked in a browser context.
 */
export function getServerEnv(): ServerEnv {
  if (typeof window !== "undefined") {
    throw new Error("getServerEnv() must only be called on the server.");
  }
  const parsed = serverEnvSchema.safeParse({
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GEMINI_MODEL: process.env.GEMINI_MODEL,
    AI_BASE_URL: process.env.AI_BASE_URL,
  });

  if (!parsed.success) {
    logEvent("warn", "config_invalid", { reason: "server_env" });
    return {
      geminiApiKey: undefined,
      geminiModel: GEMINI.DEFAULT_MODEL,
      aiBaseUrl: undefined,
    };
  }

  return {
    geminiApiKey: parsed.data.GEMINI_API_KEY,
    geminiModel: parsed.data.GEMINI_MODEL,
    aiBaseUrl: parsed.data.AI_BASE_URL,
  };
}
