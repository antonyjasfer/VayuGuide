import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, renderHook, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useAdvisoryPlan } from "@/hooks/useAdvisoryPlan";
import { AiChatPanel } from "@/components/AiChatPanel";
import { DecisionPanel } from "@/components/DecisionPanel";
import { computeCpcbNaqi } from "@/lib/domain/naqi";
import { analyzeHourlyWindows } from "@/lib/domain/windows";
import { buildDecisionContext, evaluateDecisions } from "@/lib/domain/decisions";
import * as constants from "@/lib/constants";
import { makeHour, sampleAqiContext, sampleProfile, sampleSnapshot } from "../fixtures";

afterEach(() => vi.restoreAllMocks());

describe("missing telemetry is never presented as clean air", () => {
  it("flags all-null readings as unavailable instead of AQI 0 'Good'", () => {
    const result = computeCpcbNaqi({
      pm2_5: null,
      pm10: null,
      nitrogen_dioxide: null,
      sulphur_dioxide: null,
      carbon_monoxide: null,
      ozone: null,
    });
    expect(result.dataAvailable).toBe(false);
  });

  it("skips data-gap hours when choosing the safest window", () => {
    const gap = { ...makeHour(13, 0, 0), dataAvailable: false };
    const windows = analyzeHourlyWindows([
      makeHour(10, 250, 110),
      makeHour(11, 240, 100),
      makeHour(12, 260, 120),
      gap,
      { ...gap, hourIst: 14 },
      makeHour(15, 230, 95),
      makeHour(16, 235, 98),
    ]);
    expect(windows.safestOutdoorWindow.startHourIst).toBe(15);
  });

  it("shows 'data unavailable' instead of a go-ahead verdict", () => {
    const snapshot = {
      ...sampleSnapshot,
      cpcbAqi: 0,
      category: "Good" as const,
      dataAvailable: false,
    };
    const decision = evaluateDecisions(buildDecisionContext(snapshot, sampleProfile));
    render(<DecisionPanel decision={decision} dataAvailable={false} />);
    expect(screen.getByText(/Live readings are unavailable/i)).toBeInTheDocument();
    expect(screen.queryByText("Go ahead outdoors")).toBeNull();
  });
});

describe("advisory requests are debounced", () => {
  it("sends one request for a burst of profile edits", async () => {
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({}));
    const { rerender } = renderHook(
      ({ km }) => useAdvisoryPlan(sampleAqiContext, { ...sampleProfile, dailyDistanceKm: km }),
      {
        initialProps: { km: 1 },
      },
    );
    rerender({ km: 12 });
    rerender({ km: 125 });
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1), { timeout: 2000 });
    expect(String(spy.mock.calls[0]?.[1]?.body)).toContain('"dailyDistanceKm":125');
    expect(constants.TIMING.ADVISORY_DEBOUNCE_MS).toBeGreaterThan(0);
  });
});

describe("chat history always fits the server limit", () => {
  it("trims long previous answers before sending them back", async () => {
    const long = "x".repeat(constants.INPUT_LIMITS.ANSWER_MAX_CHARS);
    const spy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(Response.json({ engine: "gemini", engineBadge: "G", answer: long }))
      .mockResolvedValueOnce(Response.json({ engine: "gemini", engineBadge: "G", answer: "ok" }));
    const user = userEvent.setup();
    render(
      <AiChatPanel aqi={sampleSnapshot} profile={sampleProfile} aqiContext={sampleAqiContext} />,
    );
    await user.click(screen.getByRole("button", { name: /kids to play outside/ }));
    await screen.findByText(long);
    await act(async () => {
      await user.click(screen.getByRole("button", { name: /commute swap/ }));
    });
    const body = JSON.parse(String(spy.mock.calls[1]?.[1]?.body)) as {
      history: Array<{ content: string }>;
    };
    expect(Math.max(...body.history.map((h) => h.content.length))).toBeLessThanOrEqual(
      constants.INPUT_LIMITS.HISTORY_MESSAGE_MAX_CHARS,
    );
  });
});

describe("constants hygiene", () => {
  it("has no unused advisory bucket constant", () => {
    expect("ADVISORY_AQI_BUCKET" in constants.CACHE).toBe(false);
  });
});

describe("AqiOverview without readings", () => {
  it("says readings are unavailable instead of showing AQI 0 · Good", async () => {
    const { AqiOverview } = await import("@/components/AqiOverview");
    render(
      <AqiOverview
        aqi={{ ...sampleSnapshot, cpcbAqi: 0, category: "Good", dataAvailable: false }}
        isLoading={false}
        error={null}
        onRefresh={() => undefined}
      />,
    );
    expect(screen.getByText(/No live pollutant readings/i)).toBeInTheDocument();
    expect(screen.queryByText(/CPCB AQI 0 · Good/)).toBeNull();
  });
});
