import { describe, expect, it } from "vitest";
import { isAbortError } from "@/lib/client/abort";

describe("isAbortError", () => {
  it("recognises DOMException and Error aborts", () => {
    expect(isAbortError(new DOMException("stop", "AbortError"))).toBe(true);
    const err = new Error("stop");
    err.name = "AbortError";
    expect(isAbortError(err)).toBe(true);
  });

  it("rejects other errors and non-errors", () => {
    expect(isAbortError(new TypeError("network"))).toBe(false);
    expect(isAbortError("AbortError")).toBe(false);
    expect(isAbortError(null)).toBe(false);
  });
});
