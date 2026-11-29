import { describe, expect, it } from "vitest";
import { getServerEnv } from "@/lib/env";

describe("getServerEnv in the browser", () => {
  it("refuses to run, so secrets can never be read client-side", () => {
    expect(() => getServerEnv()).toThrow(/server/);
  });
});
