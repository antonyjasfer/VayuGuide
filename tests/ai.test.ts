// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  generateFallbackAdvisoryPlan,
  generateFallbackChatAnswer,
} from "@/lib/ai/fallback";
import type { AqiContextInput } from "@/lib/ai/schemas";
import type { UserProfile } from "@/lib/aqi/types";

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

  it("uses Gemini 2.5 Flash when GEMINI_API_KEY is set and falls back on malformed output or error", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key-not-real");
    const { generateRecommendations, generateChatReply } = await import("@/lib/ai/gemini");

    const validPlan = generateFallbackAdvisoryPlan(severeAqi, {
      persona: "family",
      commuteMode: "car",
      dailyDistanceKm: 14,
      purifierStatus: "hepa",
      sensitivity: "elderly_child",
      language: "en",
    });

    mockGenerateContent.mockResolvedValueOnce({
      text: `\`\`\`json\n${JSON.stringify(validPlan)}\n\`\`\``,
    });

    const geminiResult = await generateRecommendations(severeAqi, {
      persona: "family",
      commuteMode: "car",
      dailyDistanceKm: 14,
      purifierStatus: "hepa",
      sensitivity: "elderly_child",
      language: "en",
    });
    expect(geminiResult.engine).toBe("gemini");
    expect(geminiResult.engineBadge).toBe("Live AQI + Gemini 2.5 Flash");

    // Invalid schema from Gemini -> resilient fallback
    mockGenerateContent.mockResolvedValueOnce({ text: JSON.stringify({ invalid: true }) });
    const schemaFallback = await generateRecommendations(severeAqi, {
      persona: "commuter",
      commuteMode: "car",
      dailyDistanceKm: 15,
      purifierStatus: "none",
      sensitivity: "none",
      language: "en",
    });
    expect(schemaFallback.engine).toBe("fallback");

    // Gemini throws -> resilient fallback
    mockGenerateContent.mockRejectedValueOnce(new Error("Rate limit"));
    const errorFallback = await generateRecommendations(severeAqi, {
      persona: "commuter",
      commuteMode: "car",
      dailyDistanceKm: 15,
      purifierStatus: "none",
      sensitivity: "none",
      language: "en",
    });
    expect(errorFallback.engine).toBe("fallback");

    // Chat Gemini success
    mockGenerateContent.mockResolvedValueOnce({
      text: "Keep kids indoors during peak smog in New Delhi.",
    });
    const chatSuccess = await generateChatReply(
      "Can kids play outside?",
      [{ role: "assistant", content: "Hello" }],
      severeAqi,
      {
        persona: "family",
        commuteMode: "car",
        dailyDistanceKm: 14,
        purifierStatus: "hepa",
        sensitivity: "elderly_child",
        language: "en",
      },
    );
    expect(chatSuccess.engine).toBe("gemini");
    expect(chatSuccess.answer).toContain("New Delhi");

    // Chat Gemini empty text -> fallback
    mockGenerateContent.mockResolvedValueOnce({ text: "   " });
    const chatEmptyFallback = await generateChatReply(
      "Best commute swap?",
      [],
      severeAqi,
      {
        persona: "commuter",
        commuteMode: "car",
        dailyDistanceKm: 14,
        purifierStatus: "none",
        sensitivity: "none",
        language: "en",
      },
    );
    expect(chatEmptyFallback.engine).toBe("fallback");

    // Chat Gemini error -> fallback
    mockGenerateContent.mockRejectedValueOnce(new Error("Network error"));
    const chatErrorFallback = await generateChatReply(
      "Best commute swap?",
      [],
      severeAqi,
      {
        persona: "commuter",
        commuteMode: "car",
        dailyDistanceKm: 14,
        purifierStatus: "none",
        sensitivity: "none",
        language: "en",
      },
    );
    expect(chatErrorFallback.engine).toBe("fallback");
  });

  it("supports HTTPS AI_BASE_URL OpenAI-compatible gateway and falls back on errors", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gateway-key");
    vi.stubEnv("GEMINI_MODEL", "free/gemini-4-hydrogen");
    vi.stubEnv("AI_BASE_URL", "https://api.apinex.bond/v1");

    const { generateRecommendations, generateChatReply } = await import("@/lib/ai/gemini");
    const validPlan = generateFallbackAdvisoryPlan(severeAqi, {
      persona: "family",
      commuteMode: "car",
      dailyDistanceKm: 14,
      purifierStatus: "hepa",
      sensitivity: "elderly_child",
      language: "en",
    });

    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify(validPlan) } }],
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: "Keep kids indoors in New Delhi today." } }],
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(new Response("Gateway error", { status: 502 }));

    const rec = await generateRecommendations(severeAqi, {
      persona: "family",
      commuteMode: "car",
      dailyDistanceKm: 14,
      purifierStatus: "hepa",
      sensitivity: "elderly_child",
      language: "en",
    });
    expect(rec.engine).toBe("gemini");
    expect(rec.engineBadge).toBe("Live AQI + free/gemini-4-hydrogen");

    const chat = await generateChatReply("Is it safe outside?", [], severeAqi, {
      persona: "family",
      commuteMode: "car",
      dailyDistanceKm: 14,
      purifierStatus: "hepa",
      sensitivity: "elderly_child",
      language: "en",
    });
    expect(chat.engine).toBe("gemini");
    expect(chat.answer).toContain("New Delhi");

    const fallbackChat = await generateChatReply("Is it safe outside?", [], severeAqi, {
      persona: "family",
      commuteMode: "car",
      dailyDistanceKm: 14,
      purifierStatus: "hepa",
      sensitivity: "elderly_child",
      language: "en",
    });
    expect(fallbackChat.engine).toBe("fallback");

    fetchSpy.mockRestore();
  });
});
