import { describe, expect, it } from "vitest";
import { PERSONAS, advisorOutputs, decisionOutputs, digest } from "./golden.helpers";

/**
 * Golden pins captured before the advisor/decision refactor (commit 0ae4d3e). Each digest covers
 * every AQI band x commute x purifier x language x sensitivity (advisor: plans + chat answers) and
 * every sensitivity x AQI band x IST hour x forecast trend x ventilation flag (decision engine).
 * Any change to wording, ordering or a verdict changes the digest.
 */
const GOLDEN: Record<(typeof PERSONAS)[number], readonly [string, string]> = {
  family: [
    "da2313e9a2368ba7a8d607fddaaeaade828d4545ec44a364a627502e2b4462d0",
    "06ff060979f80d9145af6eab5a2cac2261b23ce355ecd942b44d181f8dcd81f2",
  ],
  commuter: [
    "871d8f1aa8b7616c0fe26f9f1b0b957dbd0bcde944f9a13c5fce001517c7b9c3",
    "ae81b4d56617b3958cac976d51e78267f772a6bb70fc0581704ef75769be20c0",
  ],
  senior: [
    "5fcbe957132f548c2b1fc7ae2558aa1e25119864b021dea66c633b6880a55c12",
    "19042e8f7538feaea8f56bfa733466f3f23822f31333d9d570734b80cbed70e5",
  ],
  student: [
    "fd993607b9191fe9148d40e58cdfc36538d860d7cd1ded8df87712ca792f481d",
    "294a2aaceed9bb1e97be9bfe847c564ca0c231dc03c7c029fc808fffe0488708",
  ],
  community: [
    "ff64f87da8934e5527261720fcd2578ad24cc1ac2411bcbdf561c19dfdcae660",
    "8e6aca6c5024093bd4de49ce599ac30d0514df3ddcca9a487b56e5539571c82e",
  ],
  outdoor_worker: [
    "e868fdfed6320432f2bd1899426cf6bad9efdfa3d966261ea0cf6b2896f4a2dc",
    "2a5451fcd5e8d7f520faaafde770dd68af03c0bfd10b8de1a9e96ad983631b50",
  ],
};

describe.each(PERSONAS)("golden outputs for persona %s", (persona) => {
  it("keeps every rule-based plan and chat answer byte-identical", () => {
    expect(digest(advisorOutputs(persona))).toBe(GOLDEN[persona][0]);
  });

  it("keeps every decision-engine result byte-identical", () => {
    expect(digest(decisionOutputs(persona))).toBe(GOLDEN[persona][1]);
  });
});
