import { describe, expect, it } from "vitest";
import { toAqiContext } from "@/lib/client/context";
import { aqiContextSchema } from "@/lib/schemas";
import { sampleSnapshot } from "../../fixtures";

describe("toAqiContext", () => {
  it("maps a snapshot into a schema-valid request context with forecast range", () => {
    const ctx = toAqiContext(sampleSnapshot);
    expect(aqiContextSchema.safeParse(ctx).success).toBe(true);
    expect(ctx).toMatchObject({
      city: "New Delhi",
      cpcbAqi: 318,
      pm25: 142,
      no2: 64,
      safestOutdoorWindow: "02 PM–04 PM",
      peakSmogWindow: "08 PM–11 PM",
      nextHoursMaxAqi: 340,
      nextHoursMinAqi: 250,
    });
  });

  it("omits NO₂ when the reading is missing", () => {
    const ctx = toAqiContext({
      ...sampleSnapshot,
      readings: { ...sampleSnapshot.readings, nitrogen_dioxide: null },
      hourly: [],
    });
    expect("no2" in ctx).toBe(false);
    expect(ctx.nextHoursMaxAqi).toBe(318);
  });
});
