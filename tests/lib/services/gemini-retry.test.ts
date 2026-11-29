// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generateRecommendations } from "@/lib/services/gemini";
import { sampleAqiContext, sampleProfile } from "../../fixtures";

const generateContent = vi.fn();
vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = { generateContent };
  },
}));

beforeEach(() => {
  generateContent.mockReset();
  vi.stubEnv("GEMINI_API_KEY", "k");
  vi.stubEnv("AI_BASE_URL", "");
});
afterEach(() => vi.unstubAllEnvs());

describe("schema-less retry", () => {
  it.each([["429 RESOURCE_EXHAUSTED quota"], ["401 UNAUTHENTICATED"], ["503 UNAVAILABLE"]])(
    "does not retry on '%s' (a retry cannot fix it and would double quota use)",
    async (message) => {
      generateContent.mockRejectedValue(new Error(message));
      expect((await generateRecommendations(sampleAqiContext, sampleProfile)).engine).toBe(
        "fallback",
      );
      expect(generateContent).toHaveBeenCalledTimes(1);
    },
  );
});
