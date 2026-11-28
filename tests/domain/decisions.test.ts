import { describe, expect, it } from "vitest";
import {
  buildDecisionContext,
  evaluateDecisions,
  isHourWithin,
  type DecisionContext,
} from "@/lib/domain/decisions";
import type { AqiSnapshot, TimeWindow, UserProfile } from "@/lib/domain/types";

function window(startHourIst: number, endHourIst: number, avgAqi = 120): TimeWindow {
  return {
    startLabel: `${startHourIst}h`,
    endLabel: `${endHourIst}h`,
    startHourIst,
    endHourIst,
    avgAqi,
    avgPm25: 50,
    reason: "test",
  };
}

function ctx(overrides: Partial<DecisionContext> = {}): DecisionContext {
  const cpcbAqi = overrides.cpcbAqi ?? 80;
  return {
    cpcbAqi,
    category: "Satisfactory",
    pm25: 40,
    persona: "commuter",
    sensitivity: "none",
    currentHourIst: 11,
    nextHoursMaxAqi: cpcbAqi,
    nextHoursMinAqi: cpcbAqi,
    safestWindow: window(14, 16),
    peakWindow: window(19, 22),
    ventilationWindow: window(14, 16),
    crossVentilationAdvised: true,
    ...overrides,
  };
}

const ruleIds = (c: DecisionContext) => evaluateDecisions(c).rules.map((rule) => rule.id);

describe("decision engine — base AQI bands (general population)", () => {
  it.each([
    [80, "go"],
    [150, "caution"],
    [250, "limit"],
    [350, "avoid"],
  ] as const)("AQI %i → %s", (cpcbAqi, verdict) => {
    expect(evaluateDecisions(ctx({ cpcbAqi })).outdoorVerdict).toBe(verdict);
  });

  it("always explains the base AQI band with the live number as evidence", () => {
    const rule = evaluateDecisions(ctx({ cpcbAqi: 250 })).rules.find((r) => r.id === "base-aqi");
    expect(rule?.evidence).toContain("250");
  });
});

describe("sensitive-group rule", () => {
  it("makes seniors one band stricter (AQI 150 → limit)", () => {
    const result = evaluateDecisions(ctx({ cpcbAqi: 150, persona: "senior" }));
    expect(result.outdoorVerdict).toBe("limit");
    expect(result.isSensitive).toBe(true);
    expect(result.rules.map((r) => r.id)).toContain("sensitive-group");
  });

  it("treats families with children and asthma sensitivity as sensitive", () => {
    expect(evaluateDecisions(ctx({ cpcbAqi: 250, persona: "family" })).outdoorVerdict).toBe(
      "avoid",
    );
    expect(evaluateDecisions(ctx({ sensitivity: "asthma" })).isSensitive).toBe(true);
  });

  it("does not fire for a healthy commuter", () => {
    expect(ruleIds(ctx({ cpcbAqi: 150 }))).not.toContain("sensitive-group");
  });
});

describe("exertion rule", () => {
  it("steps students up one level above AQI 100", () => {
    const result = evaluateDecisions(ctx({ cpcbAqi: 150, persona: "student" }));
    expect(result.outdoorVerdict).toBe("limit");
    expect(result.rules.map((r) => r.id)).toContain("exertion");
  });

  it("does not fire on clean air", () => {
    expect(ruleIds(ctx({ cpcbAqi: 80, persona: "student" }))).not.toContain("exertion");
  });
});

describe("time-of-day rule", () => {
  it("is stricter inside the forecast peak-smog window", () => {
    const result = evaluateDecisions(ctx({ cpcbAqi: 150, currentHourIst: 20 }));
    expect(result.outdoorVerdict).toBe("limit");
    expect(result.rules.map((r) => r.id)).toContain("time-of-day");
  });

  it("is one level lighter inside the safest window", () => {
    const result = evaluateDecisions(ctx({ cpcbAqi: 250, currentHourIst: 14 }));
    expect(result.outdoorVerdict).toBe("caution");
  });

  it("never relaxes to 'go' above AQI 100", () => {
    expect(evaluateDecisions(ctx({ cpcbAqi: 150, currentHourIst: 15 })).outdoorVerdict).toBe(
      "caution",
    );
  });

  it("does not fire outside both windows", () => {
    expect(ruleIds(ctx({ cpcbAqi: 150, currentHourIst: 11 }))).not.toContain("time-of-day");
  });
});

describe("outdoor-worker rule", () => {
  it("replaces 'avoid' with 'limit' plus N99 and breaks, because work cannot be skipped", () => {
    const result = evaluateDecisions(ctx({ cpcbAqi: 350, persona: "outdoor_worker" }));
    expect(result.outdoorVerdict).toBe("limit");
    expect(result.maskLevel).toBe("n99");
    const rule = result.rules.find((r) => r.id === "outdoor-worker");
    expect(rule?.detail).toMatch(/break/i);
  });

  it("does not fire for outdoor workers on clean days", () => {
    expect(ruleIds(ctx({ cpcbAqi: 60, persona: "outdoor_worker" }))).not.toContain(
      "outdoor-worker",
    );
  });
});

describe("forecast-trend rule", () => {
  it("flags rising pollution when the next hours exceed now by ≥ 20 AQI", () => {
    const result = evaluateDecisions(ctx({ cpcbAqi: 150, nextHoursMaxAqi: 175 }));
    expect(result.trend).toBe("rising");
    expect(result.rules.find((r) => r.id === "forecast-trend")?.evidence).toContain("175");
  });

  it("flags falling pollution when the next hours drop by ≥ 20 AQI", () => {
    expect(evaluateDecisions(ctx({ cpcbAqi: 150, nextHoursMinAqi: 120 })).trend).toBe("falling");
  });

  it("stays quiet for small changes", () => {
    const c = ctx({ cpcbAqi: 150, nextHoursMaxAqi: 165, nextHoursMinAqi: 140 });
    expect(evaluateDecisions(c).trend).toBe("steady");
    expect(ruleIds(c)).not.toContain("forecast-trend");
  });
});

describe("mask-level rule", () => {
  it.each([
    [40, "none", "none"],
    [80, "asthma", "surgical"],
    [120, "none", "surgical"],
    [120, "asthma", "n95"],
    [180, "none", "n95"],
    [320, "none", "n99"],
  ] as const)("AQI %i with sensitivity %s → %s", (cpcbAqi, sensitivity, mask) => {
    expect(evaluateDecisions(ctx({ cpcbAqi, sensitivity })).maskLevel).toBe(mask);
  });
});

describe("ventilation-now rule", () => {
  it("says ventilate now inside the clean window when cross-ventilation is advised", () => {
    expect(evaluateDecisions(ctx({ currentHourIst: 15 })).ventilateNow).toBe(true);
  });

  it("keeps windows shut outside the window or when PM2.5 stays high", () => {
    expect(evaluateDecisions(ctx({ currentHourIst: 9 })).ventilateNow).toBe(false);
    expect(
      evaluateDecisions(ctx({ currentHourIst: 15, crossVentilationAdvised: false })).ventilateNow,
    ).toBe(false);
  });
});

describe("isHourWithin", () => {
  it("handles normal and midnight-wrapping windows", () => {
    expect(isHourWithin(20, 19, 22)).toBe(true);
    expect(isHourWithin(22, 19, 22)).toBe(false);
    expect(isHourWithin(0, 22, 1)).toBe(true);
    expect(isHourWithin(12, 22, 1)).toBe(false);
    expect(isHourWithin(5, 5, 5)).toBe(false);
  });
});

describe("headline", () => {
  it("names the verdict, AQI and IST hour", () => {
    const { headline } = evaluateDecisions(ctx({ cpcbAqi: 350, currentHourIst: 17 }));
    expect(headline).toMatch(/avoid/i);
    expect(headline).toContain("350");
    expect(headline).toContain("5 PM");
  });
});

describe("buildDecisionContext", () => {
  const profile: UserProfile = {
    persona: "senior",
    commuteMode: "wfh",
    dailyDistanceKm: 2,
    purifierStatus: "none",
    sensitivity: "asthma",
    language: "en",
  };
  const point = (hourIst: number, cpcbAqi: number) => ({
    timeIso: `2026-11-28T${String(hourIst).padStart(2, "0")}:00`,
    hourIst,
    hourLabelIst: `${hourIst}`,
    pm2_5: 80,
    pm10: 120,
    cpcbAqi,
    category: "Poor" as const,
  });
  const snapshot = {
    cpcbAqi: 200,
    category: "Moderate",
    readings: { pm2_5: 88 },
    hourly: [point(10, 200), point(11, 230), point(12, 190), point(13, 170)],
    windows: {
      safestOutdoorWindow: window(14, 16),
      safeVentilationWindow: window(14, 16),
      peakSmogWindow: window(19, 22),
      crossVentilationAdvised: false,
    },
  } as unknown as AqiSnapshot;

  it("derives IST hour from `now` and the next-hours range from the forecast", () => {
    const c = buildDecisionContext(snapshot, profile, new Date("2026-11-28T04:30:00Z"));
    expect(c.currentHourIst).toBe(10);
    expect(c.nextHoursMaxAqi).toBe(230);
    expect(c.nextHoursMinAqi).toBe(170);
    expect(c.pm25).toBe(88);
    expect(c.persona).toBe("senior");
  });

  it("falls back to the current AQI when no forecast exists", () => {
    const c = buildDecisionContext({ ...snapshot, hourly: [] }, profile);
    expect(c.nextHoursMaxAqi).toBe(200);
    expect(c.nextHoursMinAqi).toBe(200);
  });
});
