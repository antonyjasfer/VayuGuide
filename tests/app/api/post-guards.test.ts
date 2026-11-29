// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as chatPost } from "@/app/api/chat/route";
import { POST as recommendationsPost } from "@/app/api/recommendations/route";
import { chatRateLimiter, recommendationsRateLimiter } from "@/lib/security/rateLimit";
import { jsonPost, sampleAqiContext, sampleProfile } from "../../fixtures";

const routes = [
  ["/api/chat", chatPost],
  ["/api/recommendations", recommendationsPost],
] as const;

beforeEach(() => {
  chatRateLimiter.clear();
  recommendationsRateLimiter.clear();
  vi.stubEnv("GEMINI_API_KEY", "");
});
afterEach(() => vi.unstubAllEnvs());

describe.each(routes)("POST %s guards", (path, handler) => {
  it("rejects bodies over 16 KB with 413", async () => {
    const res = await handler(jsonPost(path, { padding: "x".repeat(20_000) }));
    expect(res.status).toBe(413);
  });

  it("rejects non-JSON content types with 415", async () => {
    const res = await handler(jsonPost(path, "{}", { "Content-Type": "text/plain" }));
    expect(res.status).toBe(415);
  });

  it("rejects cross-site browser requests with 403", async () => {
    const res = await handler(
      jsonPost(
        path,
        { aqiContext: sampleAqiContext, profile: sampleProfile },
        { Origin: "https://evil.example" },
      ),
    );
    expect(res.status).toBe(403);
  });

  it("rejects malformed JSON with 400 and a generic message", async () => {
    const res = await handler(jsonPost(path, "{bad"));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Invalid JSON request body." });
  });

  it("rejects schema-invalid payloads with 400", async () => {
    const res = await handler(jsonPost(path, { aqiContext: {}, profile: {} }));
    expect(res.status).toBe(400);
  });
});
