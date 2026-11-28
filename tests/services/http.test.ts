// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { dedupeInFlight, fetchJson, UpstreamError } from "@/lib/services/http";

const schema = z.object({ ok: z.boolean() });
const allowed = new URL("https://air-quality-api.open-meteo.com/v1/air-quality");

function hangingFetch() {
  return vi.spyOn(globalThis, "fetch").mockImplementation(
    (_input, init) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () =>
          reject(new DOMException("aborted", "TimeoutError")),
        );
      }),
  );
}

afterEach(() => vi.restoreAllMocks());

describe("fetchJson", () => {
  it("parses and validates JSON from an allowlisted HTTPS host", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ ok: true }));
    await expect(fetchJson(allowed, schema)).resolves.toEqual({ ok: true });
  });

  it.each([
    ["http://air-quality-api.open-meteo.com/x"],
    ["https://evil.example.com/x"],
    ["https://169.254.169.254/latest/meta-data"],
  ])("blocks %s before any network call (SSRF allowlist)", async (url) => {
    const spy = vi.spyOn(globalThis, "fetch");
    await expect(fetchJson(new URL(url), schema)).rejects.toMatchObject({ kind: "blocked" });
    expect(spy).not.toHaveBeenCalled();
  });

  it("aborts with kind 'timeout' when the upstream hangs", async () => {
    hangingFetch();
    const error = await fetchJson(allowed, schema, { timeoutMs: 20 }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(UpstreamError);
    expect(error).toMatchObject({ kind: "timeout" });
  });

  it("reports non-2xx as kind 'http' without leaking the body", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("secret stack", { status: 500 }));
    const error = await fetchJson(allowed, schema).catch((e: unknown) => e);
    expect(error).toMatchObject({ kind: "http" });
    expect(error instanceof Error ? error.message : "").not.toContain("secret");
  });

  it("reports schema mismatch and malformed JSON as kind 'invalid'", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(Response.json({ ok: "yes" }))
      .mockResolvedValueOnce(new Response("{not json", { status: 200 }));
    await expect(fetchJson(allowed, schema)).rejects.toMatchObject({ kind: "invalid" });
    await expect(fetchJson(allowed, schema)).rejects.toMatchObject({ kind: "invalid" });
  });

  it("reports connection failures as kind 'network'", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("fetch failed"));
    await expect(fetchJson(allowed, schema)).rejects.toMatchObject({ kind: "network" });
  });
});

describe("dedupeInFlight", () => {
  it("shares one in-flight promise per key and releases it after settling", async () => {
    let calls = 0;
    const task = async () => {
      calls += 1;
      await new Promise((resolve) => setTimeout(resolve, 5));
      return calls;
    };
    const [a, b] = await Promise.all([dedupeInFlight("k", task), dedupeInFlight("k", task)]);
    expect(a).toBe(1);
    expect(b).toBe(1);
    await expect(dedupeInFlight("k", task)).resolves.toBe(2);
  });

  it("releases the key after a rejection so the next call retries", async () => {
    await expect(dedupeInFlight("r", () => Promise.reject(new Error("x")))).rejects.toThrow("x");
    await expect(dedupeInFlight("r", () => Promise.resolve(7))).resolves.toBe(7);
  });
});
