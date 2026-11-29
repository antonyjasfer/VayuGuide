// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as chatPost } from "@/app/api/chat/route";
import { POST as recommendationsPost } from "@/app/api/recommendations/route";
import { chatRateLimiter, recommendationsRateLimiter } from "@/lib/security/rateLimit";
import { clearAdvisoryCache } from "@/lib/services/advisory";
import { jsonPost, sampleAqiContext, sampleProfile } from "../../fixtures";

beforeEach(() => {
  clearAdvisoryCache();
  chatRateLimiter.clear();
  recommendationsRateLimiter.clear();
  vi.stubEnv("GEMINI_API_KEY", "");
});
afterEach(() => vi.unstubAllEnvs());

describe("POST /api/recommendations (no key → rule engine)", () => {
  const body = { aqiContext: sampleAqiContext, profile: sampleProfile };

  it("returns a schema-valid fallback plan and never caches fallbacks", async () => {
    const first = await recommendationsPost(jsonPost("/api/recommendations", body));
    expect(first.status).toBe(200);
    expect(first.headers.get("X-Cache")).toBe("MISS");
    const json = (await first.json()) as { engine: string; plan: { routine: unknown[] } };
    expect(json.engine).toBe("fallback");
    expect(json.plan.routine).toHaveLength(3);
    const second = await recommendationsPost(jsonPost("/api/recommendations", body));
    expect(second.headers.get("X-Cache")).toBe("MISS");
  });

  it("rate limits with 429 and Retry-After", async () => {
    let blocked: Response | undefined;
    for (let i = 0; i < 25 && !blocked; i += 1) {
      const res = await recommendationsPost(
        jsonPost("/api/recommendations", body, { "x-forwarded-for": "203.0.113.200" }),
      );
      if (res.status === 429) blocked = res;
    }
    expect(blocked?.headers.get("Retry-After")).toMatch(/^\d+$/);
  });
});

describe("POST /api/chat (no key → rule engine)", () => {
  const ask = (question: string, ip = "203.0.113.30") =>
    chatPost(
      jsonPost(
        "/api/chat",
        { question, history: [], aqiContext: sampleAqiContext, profile: sampleProfile },
        { "x-forwarded-for": ip },
      ),
    );

  it("answers with live city numbers", async () => {
    const res = await ask("Can my kids play outside at 5 PM?");
    expect(res.status).toBe(200);
    const json = (await res.json()) as { answer: string };
    expect(json.answer).toContain("New Delhi");
    expect(json.answer).toContain("325");
  });

  it("rejects a question made only of control characters", async () => {
    expect((await ask("\u0000\u0007")).status).toBe(400);
  });

  it("rate limits with 429", async () => {
    let status = 200;
    for (let i = 0; i < 31; i += 1) status = (await ask("hi", "203.0.113.31")).status;
    expect(status).toBe(429);
  });
});
