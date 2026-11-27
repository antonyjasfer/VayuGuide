import { z } from "zod";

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
    .transform((val) => (val && val.length > 0 ? val : "gemini-2.5-flash")),
  AI_BASE_URL: z
    .string()
    .trim()
    .optional()
    .transform((val) => (val && val.length > 0 ? val.replace(/\/+$/, "") : undefined))
    .refine((val) => val === undefined || val.startsWith("https://"), {
      message: "AI_BASE_URL must use HTTPS",
    }),
});

export interface ServerEnv {
  readonly geminiApiKey: string | undefined;
  readonly geminiModel: string;
  readonly aiBaseUrl: string | undefined;
}

/**
 * Reads and validates server-only environment variables.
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
    return {
      geminiApiKey: undefined,
      geminiModel: "gemini-2.5-flash",
      aiBaseUrl: undefined,
    };
  }

  return {
    geminiApiKey: parsed.data.GEMINI_API_KEY,
    geminiModel: parsed.data.GEMINI_MODEL,
    aiBaseUrl: parsed.data.AI_BASE_URL,
  };
}
