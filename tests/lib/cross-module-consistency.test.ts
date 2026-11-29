// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getClientIdentifier } from "@/lib/security/rateLimit";
import { generateFallbackAdvisoryPlan } from "@/lib/domain/advisor";
import { evaluateDecisions, maskLevelFor, MASK_COPY } from "@/lib/domain/decisions";
import { analyzeHourlyWindows } from "@/lib/domain/windows";
import { clearAdvisoryCache, getRecommendations } from "@/lib/services/advisory";
import { generateFallbackAdvisoryPlan as plan } from "@/lib/domain/advisor";
import { makeHour, makeWindow, sampleAqiContext, sampleProfile } from "../fixtures";

const generateContent = vi.fn();
vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = { generateContent };
  },
}));

afterEach(() => vi.unstubAllEnvs());

describe("rate-limit key outside Vercel", () => {
  it("ignores a client-sent x-vercel-forwarded-for unless running on Vercel", () => {
    const req = new Request("http://x", {
      headers: { "x-vercel-forwarded-for": "9.9.9.9", "x-forwarded-for": "6.6.6.6, 203.0.113.4" },
    });
    vi.stubEnv("VERCEL", "");
    expect(getClientIdentifier(req)).toBe("203.0.113.4");
    vi.stubEnv("VERCEL", "1");
    expect(getClientIdentifier(req)).toBe("9.9.9.9");
  });
});

describe("one mask rule everywhere", () => {
  it.each([
    [120, "none", "surgical"],
    [120, "asthma", "n95"],
    [40, "asthma", "none"],
    [260, "none", "n95"],
  ] as const)(
    "AQI %i, sensitivity %s → plan and panel both say %s",
    (cpcbAqi, sensitivity, level) => {
      const profile = { ...sampleProfile, persona: "commuter" as const, sensitivity };
      const category = cpcbAqi <= 50 ? "Good" : cpcbAqi <= 200 ? "Moderate" : "Poor";
      const advice = generateFallbackAdvisoryPlan(
        { ...sampleAqiContext, cpcbAqi, category },
        profile,
      );
      expect(maskLevelFor(cpcbAqi, sensitivity !== "none")).toBe(level);
      expect(advice.routine[0]?.maskAdvice).toBe(MASK_COPY[level]);
    },
  );
});

describe("time-of-day rule on clean days", () => {
  it("does not tighten advice for the 'peak' of an already-clean day", () => {
    const result = evaluateDecisions({
      cpcbAqi: 30,
      category: "Good",
      pm25: 12,
      persona: "commuter",
      sensitivity: "none",
      currentHourIst: 20,
      nextHoursMaxAqi: 30,
      nextHoursMinAqi: 30,
      safestWindow: makeWindow(14, 16, 20, 8),
      peakWindow: makeWindow(19, 22, 40, 18),
      ventilationWindow: makeWindow(14, 16, 20, 8),
      crossVentilationAdvised: true,
    });
    expect(result.outdoorVerdict).toBe("go");
    expect(result.rules.map((r) => r.id)).not.toContain("time-of-day");
  });
});

describe("advisory cache respects the hour", () => {
  beforeEach(() => {
    clearAdvisoryCache();
    vi.stubEnv("GEMINI_API_KEY", "k");
    vi.stubEnv("AI_BASE_URL", "");
  });

  it("does not reuse a plan across IST hours (time-of-day rules may differ)", async () => {
    generateContent.mockResolvedValue({
      text: JSON.stringify(plan(sampleAqiContext, sampleProfile)),
    });
    await getRecommendations(sampleAqiContext, sampleProfile, new Date("2026-11-27T03:25:00Z"));
    const sameHour = await getRecommendations(
      sampleAqiContext,
      sampleProfile,
      new Date("2026-11-27T03:29:00Z"),
    );
    const nextHour = await getRecommendations(
      sampleAqiContext,
      sampleProfile,
      new Date("2026-11-27T03:35:00Z"),
    );
    expect(sameHour.cacheHit).toBe(true);
    expect(nextHour.cacheHit).toBe(false);
  });
});

describe("window end at the forecast edge", () => {
  it("ends a 2-hour window two hours after it starts, even at the last forecast point", () => {
    const hours = [
      makeHour(19, 300, 150),
      makeHour(20, 310, 155),
      makeHour(21, 200, 60),
      makeHour(22, 190, 55),
    ];
    const { safeVentilationWindow } = analyzeHourlyWindows(hours);
    expect(safeVentilationWindow).toMatchObject({
      startHourIst: 21,
      endHourIst: 23,
      endLabel: "11 PM",
    });
  });
});
