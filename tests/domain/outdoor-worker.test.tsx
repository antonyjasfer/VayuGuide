import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { calculateDirectImpact } from "@/lib/domain/impact";
import { generateFallbackAdvisoryPlan } from "@/lib/domain/advisor";
import { userProfileSchema } from "@/lib/schemas";
import { PersonaConfigurator } from "@/components/PersonaConfigurator";
import type { AqiSnapshot, UserProfile } from "@/lib/domain/types";
import type { AqiContextInput } from "@/lib/schemas";

const worker: UserProfile = {
  persona: "outdoor_worker",
  commuteMode: "two_wheeler",
  dailyDistanceKm: 40,
  purifierStatus: "none",
  sensitivity: "none",
  language: "en",
};

const tw = (startHourIst: number, endHourIst: number, avgPm25: number) => ({
  startLabel: "x",
  endLabel: "y",
  startHourIst,
  endHourIst,
  avgAqi: 200,
  avgPm25,
  reason: "r",
});

const snapshot: AqiSnapshot = {
  location: { name: "New Delhi", state: "Delhi", latitude: 28.6, longitude: 77.2 },
  cpcbAqi: 320,
  category: "Very Poor",
  dominantPollutant: "PM2.5",
  dominantPollutantId: "pm2_5",
  subIndices: [],
  readings: {
    pm2_5: 150,
    pm10: 230,
    nitrogen_dioxide: 60,
    sulphur_dioxide: 10,
    carbon_monoxide: 1500,
    ozone: 30,
  },
  hourly: [],
  windows: {
    safestOutdoorWindow: tw(14, 16, 110),
    safeVentilationWindow: tw(14, 16, 110),
    peakSmogWindow: tw(20, 23, 190),
    crossVentilationAdvised: false,
  },
  source: "test",
  fetchedAtIso: "2026-11-28T08:00:00Z",
  fetchedAtIst: "28 Nov 2026, 01:30 PM IST",
};

const ctx: AqiContextInput = {
  city: "New Delhi",
  state: "Delhi",
  latitude: 28.6,
  longitude: 77.2,
  cpcbAqi: 320,
  category: "Very Poor",
  dominantPollutant: "PM2.5",
  pm25: 150,
  pm10: 230,
  safestOutdoorWindow: "02 PM–04 PM",
  safeVentilationWindow: "02 PM–04 PM",
  peakSmogWindow: "08 PM–11 PM",
  crossVentilationAdvised: false,
  fetchedAtIst: "28 Nov 2026, 01:30 PM IST",
};

describe("outdoor-worker persona", () => {
  it("is accepted by the profile schema", () => {
    expect(userProfileSchema.safeParse(worker).success).toBe(true);
  });

  it("models 8 outdoor hours, so baseline exposure exceeds a commuter's", () => {
    const workerImpact = calculateDirectImpact(snapshot, worker);
    const commuterImpact = calculateDirectImpact(snapshot, { ...worker, persona: "commuter" });
    expect(workerImpact.health.baselineInhaledPm25UgDay).toBeGreaterThan(
      commuterImpact.health.baselineInhaledPm25UgDay,
    );
    expect(workerImpact.assumptions[0]).toContain("8h outdoor");
  });

  it("gets a shift-specific morning routine with hourly breaks", () => {
    const plan = generateFallbackAdvisoryPlan(ctx, worker);
    expect(plan.routine[0]?.guidance).toMatch(/break/i);
  });

  it("is selectable in the profile editor", () => {
    render(<PersonaConfigurator profile={worker} onChange={() => undefined} />);
    expect(screen.getByRole("option", { name: /Outdoor Worker/i })).toBeInTheDocument();
  });
});
