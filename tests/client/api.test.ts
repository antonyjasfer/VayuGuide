import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { requestJson } from "@/lib/client/api";

const schema = z.object({ value: z.number() });
afterEach(() => vi.restoreAllMocks());

describe("requestJson", () => {
  it("returns validated data on success", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ value: 3 }));
    await expect(requestJson("/api/x", schema, { fallbackError: "nope" })).resolves.toEqual({
      ok: true,
      data: { value: 3 },
    });
  });

  it("surfaces the server's generic error message on non-2xx", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json({ error: "Too many searches." }, { status: 429 }),
    );
    await expect(requestJson("/api/x", schema, { fallbackError: "nope" })).resolves.toEqual({
      ok: false,
      aborted: false,
      error: "Too many searches.",
    });
  });

  it("uses the fallback message when the error body is missing or the shape is wrong", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response("<html>", { status: 500 }))
      .mockResolvedValueOnce(Response.json({ value: "three" }));
    expect(await requestJson("/api/x", schema, { fallbackError: "Try again." })).toMatchObject({
      error: "Try again.",
    });
    expect(await requestJson("/api/x", schema, { fallbackError: "Try again." })).toMatchObject({
      error: "Try again.",
    });
  });

  it("flags aborted requests so callers can ignore them", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new DOMException("x", "AbortError"));
    expect(await requestJson("/api/x", schema, { fallbackError: "f" })).toMatchObject({
      ok: false,
      aborted: true,
    });
  });

  it("maps network failures to the fallback message", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("offline"));
    expect(await requestJson("/api/x", schema, { fallbackError: "Offline." })).toEqual({
      ok: false,
      aborted: false,
      error: "Offline.",
    });
  });

  it("sends JSON bodies with the right content type", async () => {
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ value: 1 }));
    await requestJson("/api/x", schema, { fallbackError: "f", body: { a: 1 } });
    const init = spy.mock.calls[0]?.[1];
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("Content-Type")).toBe("application/json");
    expect(init?.body).toBe('{"a":1}');
  });
});
