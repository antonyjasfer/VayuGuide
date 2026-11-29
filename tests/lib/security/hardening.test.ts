// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getClientIdentifier } from "@/lib/security/rateLimit";
import { aqiContextSchema } from "@/lib/schemas";
import { GET as aqiGet } from "@/app/api/aqi/route";
import { aqiRateLimiter } from "@/lib/security/rateLimit";
import { clearAdvisoryCache, getRecommendations } from "@/lib/services/advisory";
import { fetchJson } from "@/lib/services/http";
import { z } from "zod";
import { sampleAqiContext, sampleProfile } from "../../fixtures";

const generateContent = vi.fn();
vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = { generateContent };
  },
}));

const req = (headers: Record<string, string>) => new Request("http://x/api", { headers });

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("client identification for rate limiting", () => {
  it("prefers Vercel's platform header on Vercel, where clients cannot spoof it", () => {
    vi.stubEnv("VERCEL", "1");
    expect(
      getClientIdentifier(
        req({ "x-vercel-forwarded-for": "198.51.100.7", "x-forwarded-for": "1.1.1.1" }),
      ),
    ).toBe("198.51.100.7");
  });

  it("uses the proxy-appended (rightmost) X-Forwarded-For entry, not the client-supplied first one", () => {
    expect(getClientIdentifier(req({ "x-forwarded-for": "6.6.6.6, 203.0.113.4" }))).toBe(
      "203.0.113.4",
    );
  });

  it("honours TRUSTED_PROXY_HOPS for chained proxies", () => {
    vi.stubEnv("TRUSTED_PROXY_HOPS", "2");
    expect(getClientIdentifier(req({ "x-forwarded-for": "6.6.6.6, 203.0.113.4, 10.0.0.1" }))).toBe(
      "203.0.113.4",
    );
  });

  it("falls back to x-real-ip, then a shared bucket", () => {
    expect(getClientIdentifier(req({ "x-real-ip": "192.0.2.5" }))).toBe("192.0.2.5");
    expect(getClientIdentifier(req({}))).toBe("unknown-client");
  });
});

describe("advisory context integrity", () => {
  it("rejects a category that contradicts the AQI value", () => {
    expect(aqiContextSchema.safeParse({ ...sampleAqiContext, category: "Good" }).success).toBe(
      false,
    );
    expect(aqiContextSchema.safeParse(sampleAqiContext).success).toBe(true);
  });
});

describe("advisory cache", () => {
  beforeEach(() => {
    clearAdvisoryCache();
    generateContent.mockReset();
    vi.stubEnv("GEMINI_API_KEY", "k");
    vi.stubEnv("AI_BASE_URL", "");
    vi.stubEnv("GEMINI_MODEL", "");
  });

  it("keys on every prompt field, so forged PM2.5 cannot poison other users' plans", async () => {
    generateContent.mockResolvedValue({ text: "{}" });
    await getRecommendations(sampleAqiContext, sampleProfile);
    const forged = await getRecommendations({ ...sampleAqiContext, pm25: 151 }, sampleProfile);
    expect(forged.cacheHit).toBe(false);
  });

  it("does not cache fallback plans, so recovery is immediate", async () => {
    generateContent.mockRejectedValueOnce(new Error("quota"));
    const first = await getRecommendations(sampleAqiContext, sampleProfile);
    expect(first.payload.engine).toBe("fallback");
    const second = await getRecommendations(sampleAqiContext, sampleProfile);
    expect(second.cacheHit).toBe(false);
  });

  it("falls back if the plan leaks the prompt canary", async () => {
    const { PROMPT_CANARY } = await import("@/lib/services/prompts");
    const { generateFallbackAdvisoryPlan } = await import("@/lib/domain/advisor");
    const plan = generateFallbackAdvisoryPlan(sampleAqiContext, sampleProfile);
    generateContent.mockResolvedValueOnce({
      text: JSON.stringify({ ...plan, headline: `leak ${PROMPT_CANARY}` }),
    });
    expect((await getRecommendations(sampleAqiContext, sampleProfile)).payload.engine).toBe(
      "fallback",
    );
  });
});

describe("prompt canary", () => {
  it("is generated per process, not a constant from the public repo", async () => {
    const { PROMPT_CANARY } = await import("@/lib/services/prompts");
    expect(PROMPT_CANARY).not.toBe("VG-CANARY-7f3a91");
    expect(PROMPT_CANARY).toMatch(/^VG-[0-9a-f-]{36}$/);
  });
});

describe("AQI coordinate bounds", () => {
  beforeEach(() => aqiRateLimiter.clear());
  it.each([
    ["lat=&lon=", "empty values"],
    ["lat=51.5&lon=-0.12", "outside India"],
  ])("rejects %s (%s) with 400 before any upstream call", async (query) => {
    const spy = vi.spyOn(globalThis, "fetch");
    const res = await aqiGet(new Request(`http://localhost/api/aqi?${query}`));
    expect(res.status).toBe(400);
    expect(spy).not.toHaveBeenCalled();
  });
});

describe("upstream fetch hardening", () => {
  const url = new URL("https://air-quality-api.open-meteo.com/v1/air-quality");

  it("refuses redirects so an allowlisted host cannot bounce to another host", async () => {
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ ok: true }));
    await fetchJson(url, z.object({ ok: z.boolean() }));
    expect(spy.mock.calls[0]?.[1]?.redirect).toBe("error");
  });

  it("keeps the timeout armed while the body is being read", async () => {
    let streamController: ReadableStreamDefaultController | undefined;
    const stalledBody = new ReadableStream({
      start(controller) {
        streamController = controller;
      },
    });
    // Mirrors real fetch: aborting the signal errors the in-flight body stream.
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_u, init) => {
      init?.signal?.addEventListener("abort", () =>
        streamController?.error(new DOMException("aborted", "AbortError")),
      );
      return new Response(stalledBody, { status: 200 });
    });
    await expect(fetchJson(url, z.object({}), { timeoutMs: 30 })).rejects.toMatchObject({
      kind: "timeout",
    });
  });
});
