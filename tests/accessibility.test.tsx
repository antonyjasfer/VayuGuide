import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "vitest-axe";
import type { AqiSnapshot } from "@/lib/domain/types";
import type { RecommendationsResponsePayload } from "@/lib/schemas";
import { generateFallbackAdvisoryPlan } from "@/lib/domain/advisor";
import { DEFAULT_PRESET } from "@/lib/presets";
import { VayuGuideWorkspace } from "@/components/VayuGuideWorkspace";
import { PersonaConfigurator } from "@/components/PersonaConfigurator";
import { AdvisoryTabs } from "@/components/AdvisoryTabs";
import { LocationSelector } from "@/components/LocationSelector";
import { ErrorBoundary } from "@/components/ErrorBoundary";

const mockAqiSnapshot: AqiSnapshot = {
  location: {
    name: "New Delhi",
    state: "Delhi",
    latitude: 28.6139,
    longitude: 77.209,
  },
  cpcbAqi: 318,
  category: "Very Poor",
  dominantPollutant: "PM2.5",
  dominantPollutantId: "pm2_5",
  subIndices: [
    { pollutant: "pm2_5", label: "PM2.5", concentration: 142, unit: "µg/m³", subIndex: 318 },
    { pollutant: "pm10", label: "PM10", concentration: 220, unit: "µg/m³", subIndex: 180 },
  ],
  readings: {
    pm2_5: 142,
    pm10: 220,
    nitrogen_dioxide: 64,
    sulphur_dioxide: 16,
    carbon_monoxide: 1600,
    ozone: 40,
  },
  hourly: [
    {
      timeIso: "2026-11-27T14:00",
      hourIst: 14,
      hourLabelIst: "02 PM",
      pm2_5: 110,
      pm10: 170,
      cpcbAqi: 267,
      category: "Poor",
    },
    {
      timeIso: "2026-11-27T15:00",
      hourIst: 15,
      hourLabelIst: "03 PM",
      pm2_5: 105,
      pm10: 165,
      cpcbAqi: 250,
      category: "Poor",
    },
    {
      timeIso: "2026-11-27T20:00",
      hourIst: 20,
      hourLabelIst: "08 PM",
      pm2_5: 175,
      pm10: 260,
      cpcbAqi: 342,
      category: "Very Poor",
    },
  ],
  windows: {
    safestOutdoorWindow: {
      startLabel: "02 PM",
      endLabel: "04 PM",
      startHourIst: 14,
      endHourIst: 16,
      avgAqi: 258,
      avgPm25: 107.5,
      reason: "Midday dispersion",
    },
    safeVentilationWindow: {
      startLabel: "02 PM",
      endLabel: "04 PM",
      startHourIst: 14,
      endHourIst: 16,
      avgAqi: 258,
      avgPm25: 107.5,
      reason: "Brief purge",
    },
    peakSmogWindow: {
      startLabel: "08 PM",
      endLabel: "11 PM",
      startHourIst: 14,
      endHourIst: 16,
      avgAqi: 342,
      avgPm25: 175,
      reason: "Evening inversion",
    },
    crossVentilationAdvised: false,
  },
  source: "Open-Meteo Air Quality + CPCB NAQI Formula",
  fetchedAtIso: "2026-11-27T08:30:00.000Z",
  fetchedAtIst: "27 Nov 2026, 02:00 PM IST",
};

const mockAdvisory: RecommendationsResponsePayload = {
  engine: "fallback",
  engineBadge: "Live AQI + Rule-Based Engine (Fallback)",
  plan: generateFallbackAdvisoryPlan(
    {
      city: "New Delhi",
      state: "Delhi",
      latitude: 28.6139,
      longitude: 77.209,
      cpcbAqi: 318,
      category: "Very Poor",
      dominantPollutant: "PM2.5",
      pm25: 142,
      pm10: 220,
      no2: 64,
      safestOutdoorWindow: "02 PM–04 PM",
      safeVentilationWindow: "02 PM–04 PM",
      peakSmogWindow: "08 PM–11 PM",
      crossVentilationAdvised: false,
      fetchedAtIst: "27 Nov 2026, 02:00 PM IST",
    },
    DEFAULT_PRESET.profile,
  ),
};

describe("Accessibility & UI interaction", () => {
  it("has zero WCAG accessibility violations on the full VayuGuide workspace", async () => {
    const { container } = render(
      <main>
        <h1>VayuGuide</h1>
        <VayuGuideWorkspace initialAqi={mockAqiSnapshot} initialAdvisory={mockAdvisory} />
      </main>,
    );

    expect(screen.getByText(/CPCB AQI 318 · Very Poor/i)).toBeInTheDocument();
    expect(screen.getByText(/Open-Meteo Air Quality \+ CPCB NAQI Formula/i)).toBeInTheDocument();
    expect(screen.getByText(/27 Nov 2026, 02:00 PM IST/i)).toBeInTheDocument();

    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  it("has zero WCAG violations on PersonaConfigurator and updates form controls cleanly", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    const { container } = render(
      <PersonaConfigurator profile={DEFAULT_PRESET.profile} onChange={onChange} />,
    );

    const personaSelect = screen.getByLabelText("Household Persona");
    await user.selectOptions(personaSelect, "senior");
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ persona: "senior" }));

    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  it("supports keyboard navigation across AdvisoryTabs with zero WCAG violations", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <AdvisoryTabs
        advisory={mockAdvisory}
        isLoading={false}
        error={null}
        onRegenerate={vi.fn()}
      />,
    );

    const routineTab = screen.getByRole("tab", { name: /Low-Emission Daily Routine/i });
    routineTab.focus();
    await user.keyboard("{ArrowRight}");

    expect(screen.getByText(/Safe Ventilation Window/i)).toBeInTheDocument();

    await user.keyboard("{ArrowRight}");
    expect(screen.getByText(/Eliminate Open Waste Burning/i)).toBeInTheDocument();

    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  it("has zero WCAG violations on LocationSelector", async () => {
    const { container } = render(
      <LocationSelector
        activeLocation={DEFAULT_PRESET.location}
        activePresetId={DEFAULT_PRESET.id}
        isLoadingAqi={false}
        onSelectLocation={vi.fn()}
        onSelectPreset={vi.fn()}
      />,
    );

    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  it("renders ErrorBoundary fallback alert safely when a child throws", () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    function BrokenChild(): React.ReactNode {
      throw new Error("Simulated crash");
    }

    render(
      <ErrorBoundary>
        <BrokenChild />
      </ErrorBoundary>,
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      /Something went wrong in the advisory workspace/i,
    );
    consoleSpy.mockRestore();
  });
});
