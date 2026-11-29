// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readJsonBody } from "@/lib/http/body";
import { checkSameOrigin, enforceRateLimit, upstreamFailure } from "@/lib/http/responses";
import { SlidingWindowRateLimiter } from "@/lib/security/rateLimit";
import { UpstreamError } from "@/lib/services/http";

const post = (body: string, headers: Record<string, string> = {}) =>
  new Request("https://vayu.example/api/x", {
    method: "POST",
    headers: { "content-type": "application/json", host: "vayu.example", ...headers },
    body,
  });

describe("readJsonBody", () => {
  it("parses a small JSON body", async () => {
    const result = await readJsonBody(post('{"a":1}'), 100);
    expect(result).toEqual({ ok: true, data: { a: 1 } });
  });

  it("rejects non-JSON content types with 415", async () => {
    const result = await readJsonBody(post("a=1", { "content-type": "text/plain" }), 100);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.response.status).toBe(415);
  });

  it("rejects bodies over the byte limit with 413 even without content-length", async () => {
    const result = await readJsonBody(post(JSON.stringify({ q: "x".repeat(500) })), 100);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.response.status).toBe(413);
  });

  it("rejects a declared content-length over the limit before reading", async () => {
    const result = await readJsonBody(post("{}", { "content-length": "999999" }), 100);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.response.status).toBe(413);
  });

  it("rejects malformed JSON with a generic 400", async () => {
    const result = await readJsonBody(post("{oops"), 100);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(400);
      const body = (await result.response.json()) as { error: string };
      expect(body.error).not.toMatch(/position|token|SyntaxError/i);
    }
  });
});

describe("checkSameOrigin", () => {
  it("allows same-origin and origin-less (non-browser) requests", () => {
    expect(checkSameOrigin(post("{}", { origin: "https://vayu.example" }))).toBeNull();
    expect(checkSameOrigin(post("{}"))).toBeNull();
  });

  it("blocks cross-site browser POSTs with 403", () => {
    expect(checkSameOrigin(post("{}", { origin: "https://evil.example" }))?.status).toBe(403);
    expect(checkSameOrigin(post("{}", { origin: "not a url" }))?.status).toBe(403);
  });
});

describe("enforceRateLimit", () => {
  it("returns 429 with Retry-After once the window is exhausted", async () => {
    const limiter = new SlidingWindowRateLimiter(1, 60_000, 10);
    const req = post("{}", { "x-forwarded-for": "203.0.113.9" });
    expect(enforceRateLimit(limiter, req, "slow down")).toBeNull();
    const blocked = enforceRateLimit(limiter, req, "slow down");
    expect(blocked?.status).toBe(429);
    expect(blocked?.headers.get("Retry-After")).toMatch(/^\d+$/);
    expect(await blocked?.json()).toEqual({ error: "slow down" });
  });
});

describe("upstreamFailure", () => {
  it("maps upstream timeouts to 504, other upstream failures to 502 and own bugs to 500", async () => {
    const timeout = upstreamFailure(
      "aqi",
      new UpstreamError("timeout", "internal detail"),
      "Try later.",
    );
    expect(timeout.status).toBe(504);
    expect(await timeout.json()).toEqual({ error: "Try later." });
    expect(upstreamFailure("aqi", new UpstreamError("http", "500"), "Try later.").status).toBe(502);
    // Not an upstream failure: a bug in our own code is a generic 500.
    expect(upstreamFailure("aqi", new Error("boom"), "Try later.").status).toBe(500);
  });
});
