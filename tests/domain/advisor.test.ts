// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generateFallbackAdvisoryPlan, generateFallbackChatAnswer } from "@/lib/domain/advisor";
import type { AqiContextInput } from "@/lib/schemas";
import type { UserProfile } from "@/lib/domain/types";

const mockGenerateContent = vi.fn();

vi.mock("@google/genai", () => ({
  GoogleGenAI: vi.fn().mockImplementation(() => ({
    models: {
      generateContent: mockGenerateContent,
    },
  })),
}));

const severeAqi: AqiContextInput = {
  city: "New Delhi",
  state: "Delhi",
  latitude: 28.6139,
  longitude: 77.209,
  cpcbAqi: 355,
  category: "Very Poor",
  dominantPollutant: "PM2.5",
  pm25: 192,
  pm10: 295,
  no2: 88,
  safestOutdoorWindow: "02 PM–04 PM",
  safeVentilationWindow: "02 PM–04 PM",
  peakSmogWindow: "08 PM–11 PM",
  crossVentilationAdvised: false,
  fetchedAtIst: "27 Nov 2026, 02:00 PM IST",
};

const moderateAqi: AqiContextInput = {
  ...severeAqi,
  city: "Bengaluru",
  state: "Karnataka",
  cpcbAqi: 95,
  category: "Satisfactory",
  pm25: 42,
  pm10: 85,
  crossVentilationAdvised: true,
};

describe("AI advisory & fallback engines", () => {
  beforeEach(() => {
    mockGenerateContent.mockReset();
    vi.stubEnv("GEMINI_API_KEY", "");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("generates distinct persona & purifier fallback plans across English and Hindi", () => {
    const profiles: UserProfile[] = [
      {
        persona: "senior",
        commuteMode: "wfh",
        dailyDistanceKm: 0,
        purifierStatus: "diy",
        sensitivity: "asthma",
        language: "hi",
      },
      {
        persona: "student",
        commuteMode: "two_wheeler",
        dailyDistanceKm: 12,
        purifierStatus: "none",
        sensitivity: "none",
        language: "en",
      },
      {
        persona: "community",
        commuteMode: "transit",
        dailyDistanceKm: 10,
        purifierStatus: "none",
        sensitivity: "none",
        language: "en",
      },
      {
        persona: "commuter",
        commuteMode: "auto_cab",
        dailyDistanceKm: 18,
        purifierStatus: "hepa",
        sensitivity: "none",
        language: "en",
      },
    ];

    for (const profile of profiles) {
      const plan = generateFallbackAdvisoryPlan(
        profile.persona === "student" ? moderateAqi : severeAqi,
        profile,
      );
      expect(plan.routine).toHaveLength(3);
      expect(plan.iaqStrategy.hacks.length).toBeGreaterThanOrEqual(3);
      expect(plan.sustainableAlternatives.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("answers indoor, commute, kids-outdoor (Hindi), and general fallback queries", () => {
    const hindiFamily: UserProfile = {
      persona: "family",
      commuteMode: "car",
      dailyDistanceKm: 14,
      purifierStatus: "none",
      sensitivity: "elderly_child",
      language: "hi",
    };

    const kidsReply = generateFallbackChatAnswer(
      "Is it safe for my kids to play outside at 5 PM?",
      severeAqi,
      hindiFamily,
    );
    expect(kidsReply).toContain("355");

    const indoorReply = generateFallbackChatAnswer(
      "Low-cost indoor air hacks under ₹1,000",
      severeAqi,
      { ...hindiFamily, language: "en" },
    );
    expect(indoorReply).toContain("02 PM–04 PM");

    const commuteReply = generateFallbackChatAnswer(
      "Best commute swap for my route today",
      severeAqi,
      { ...hindiFamily, language: "en" },
    );
    expect(commuteReply).toContain("14 km");

    const generalReply = generateFallbackChatAnswer("What is causing smog?", moderateAqi, {
      ...hindiFamily,
      commuteMode: "two_wheeler",
      language: "en",
    });
    expect(generalReply).toContain("Bengaluru");
  });
});
