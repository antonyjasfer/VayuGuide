// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { decideFromContext, parseWindowHours } from "@/lib/services/grounding";
import { getServerEnv } from "@/lib/env";
import { buildAdvisoryPrompt, buildChatPrompt } from "@/lib/services/prompts";
import { sampleAqiContext, sampleProfile } from "../../fixtures";

afterEach(() => vi.unstubAllEnvs());

describe("parseWindowHours", () => {
  it.each([
    ["02 PM–04 PM", [14, 16]],
    ["12 AM–03 AM", [0, 3]],
    ["11 PM–01 AM", [23, 1]],
    ["12 PM–01 PM", [12, 13]],
  ] as const)("%s → %j", (label, hours) => {
    expect(parseWindowHours(label)).toEqual(hours);
  });

  it("returns undefined without two clock times", () => {
    expect(parseWindowHours("afternoon")).toBeUndefined();
  });
});

describe("decideFromContext", () => {
  it("re-derives the verdict server-side, using defaults for unparsable windows", () => {
    const decision = decideFromContext(
      { ...sampleAqiContext, safestOutdoorWindow: "later", nextHoursMaxAqi: 360 },
      sampleProfile,
      new Date("2026-11-27T05:30:00Z"),
    );
    expect(decision.outdoorVerdict).toBe("avoid");
    expect(decision.trend).toBe("rising");
  });
});

describe("prompts", () => {
  const decision = decideFromContext(sampleAqiContext, sampleProfile);

  it("asks for Hindi output when the household prefers Hindi", () => {
    const { systemInstruction } = buildAdvisoryPrompt(
      sampleAqiContext,
      { ...sampleProfile, language: "hi" },
      decision,
    );
    expect(systemInstruction).toMatch(/Hindi/);
    const chat = buildChatPrompt(
      "hi",
      [],
      sampleAqiContext,
      { ...sampleProfile, language: "hi" },
      decision,
    );
    expect(chat.systemInstruction).toMatch(/Hindi/);
  });

  it("only forwards the most recent history turns", () => {
    const history = Array.from({ length: 8 }, (_, i) => ({
      role: "user" as const,
      content: `q${i}`,
    }));
    const { turns } = buildChatPrompt("now?", history, sampleAqiContext, sampleProfile, decision);
    expect(turns).toHaveLength(7);
    expect(turns[0]?.text).toBe("q2");
  });
});

describe("getServerEnv", () => {
  it("defaults the model and strips trailing slashes from the gateway URL", () => {
    vi.stubEnv("GEMINI_API_KEY", " key ");
    vi.stubEnv("GEMINI_MODEL", "");
    vi.stubEnv("AI_BASE_URL", "https://gw.example/v1///");
    expect(getServerEnv()).toEqual({
      geminiApiKey: "key",
      geminiModel: "gemini-2.5-flash",
      aiBaseUrl: "https://gw.example/v1",
    });
  });

  it("fails safe (no key, no gateway) when AI_BASE_URL is not HTTPS", () => {
    vi.stubEnv("GEMINI_API_KEY", "key");
    vi.stubEnv("AI_BASE_URL", "http://insecure.example");
    expect(getServerEnv()).toEqual({
      geminiApiKey: undefined,
      geminiModel: "gemini-2.5-flash",
      aiBaseUrl: undefined,
    });
  });
});
