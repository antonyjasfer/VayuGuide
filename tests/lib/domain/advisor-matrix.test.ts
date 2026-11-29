import { describe, expect, it } from "vitest";
import { generateFallbackAdvisoryPlan, generateFallbackChatAnswer } from "@/lib/domain/advisor";
import { calculateDirectImpact, maskFiltrationFor } from "@/lib/domain/impact";
import { advisoryPlanSchema } from "@/lib/schemas";
import type { CommuteMode, PersonaId, PurifierStatus, UserProfile } from "@/lib/domain/types";
import { sampleAqiContext, sampleProfile, sampleSnapshot } from "../../fixtures";

const personas: PersonaId[] = [
  "family",
  "commuter",
  "senior",
  "student",
  "community",
  "outdoor_worker",
];
const purifiers: PurifierStatus[] = ["none", "hepa", "diy"];
const commutes: CommuteMode[] = ["car", "auto_cab", "two_wheeler", "transit", "walk_cycle", "wfh"];
const cleanCtx = {
  ...sampleAqiContext,
  cpcbAqi: 85,
  category: "Satisfactory" as const,
  pm25: 40,
  crossVentilationAdvised: true,
};

describe("rule-based advisory plan matrix", () => {
  for (const persona of personas) {
    for (const ctx of [sampleAqiContext, cleanCtx]) {
      it(`is schema-valid and persona-specific for ${persona} at AQI ${ctx.cpcbAqi}`, () => {
        for (const language of ["en", "hi"] as const) {
          const plan = generateFallbackAdvisoryPlan(ctx, { ...sampleProfile, persona, language });
          expect(advisoryPlanSchema.safeParse(plan).success).toBe(true);
          expect(plan.headline).toContain(String(ctx.cpcbAqi));
        }
      });
    }
  }

  it.each(purifiers)(
    "tailors the purifier hack and evening plan for purifier=%s",
    (purifierStatus) => {
      const plan = generateFallbackAdvisoryPlan(sampleAqiContext, {
        ...sampleProfile,
        purifierStatus,
      });
      const tiers = plan.iaqStrategy.hacks.map((h) => h.budgetTier);
      expect(tiers[0]).toBe(purifierStatus === "hepa" ? "HEPA / Appliance" : "Low Cost (< ₹1,500)");
      expect(plan.routine[2]?.guidance).toMatch(
        purifierStatus === "hepa" ? /HEPA/ : purifierStatus === "diy" ? /DIY/ : /wet-mopping/,
      );
    },
  );

  it.each(commutes)("offers a commute swap for mode=%s", (commuteMode) => {
    const plan = generateFallbackAdvisoryPlan(cleanCtx, { ...sampleProfile, commuteMode });
    expect(plan.sustainableAlternatives[0]?.title).toMatch(/Metro|Bus|Trip-Chaining/);
    expect(plan.iaqStrategy.ventilationRule).toMatch(/20–30 minutes/);
  });
});

describe("rule-based chat answers", () => {
  const ask = (q: string, profile: UserProfile = sampleProfile, ctx = sampleAqiContext) =>
    generateFallbackChatAnswer(q, ctx, profile);

  it("routes outdoor questions and says it is fine on clean days", () => {
    expect(ask("can I go for a walk", sampleProfile, cleanCtx)).toMatch(/reasonable/);
    expect(ask("can kids play", { ...sampleProfile, language: "hi" }, cleanCtx)).toMatch(/के बीच/);
  });

  it("routes indoor-air and commute questions", () => {
    expect(ask("best purifier hack under 1000")).toMatch(/₹1,000/);
    expect(ask("should I take the metro")).toMatch(/Metro/);
    expect(ask("commute advice", { ...sampleProfile, commuteMode: "two_wheeler" })).toMatch(/N95/);
  });

  it("gives a grounded general summary otherwise", () => {
    expect(ask("hello")).toMatch(/Live New Delhi telemetry/);
  });
});

describe("impact model branches", () => {
  it.each([
    [350, 0.9],
    [180, 0.85],
    [120, 0.5],
    [60, 0.1],
  ])("mask filtration at AQI %i is %f", (aqi, factor) => {
    expect(maskFiltrationFor(aqi)).toBe(factor);
  });

  it("uses safe defaults when PM2.5 and window averages are missing", () => {
    const snapshot = {
      ...sampleSnapshot,
      readings: { ...sampleSnapshot.readings, pm2_5: null },
      windows: {
        ...sampleSnapshot.windows,
        safestOutdoorWindow: { ...sampleSnapshot.windows.safestOutdoorWindow, avgPm25: 0 },
        peakSmogWindow: { ...sampleSnapshot.windows.peakSmogWindow, avgPm25: 0 },
      },
    };
    const impact = calculateDirectImpact(snapshot, { ...sampleProfile, commuteMode: "wfh" });
    expect(impact.assumptions[2]).toContain("35.1 µg/m³");
    expect(impact.health.dailyPm25ReductionUg).toBeGreaterThan(0);
  });

  it.each(commutes)("never reports negative savings for %s", (commuteMode) => {
    const impact = calculateDirectImpact(sampleSnapshot, { ...sampleProfile, commuteMode });
    expect(impact.emissions.weeklyCo2AvoidedKg).toBeGreaterThanOrEqual(0);
    expect(impact.emissions.weeklyTailpipePm25AvoidedG).toBeGreaterThanOrEqual(0);
  });
});
