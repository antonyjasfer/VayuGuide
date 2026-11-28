import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "vitest-axe";
import type { RecommendationsResponsePayload } from "@/lib/schemas";
import { generateFallbackAdvisoryPlan } from "@/lib/domain/advisor";
import { DEFAULT_PRESET } from "@/lib/presets";
import { PersonaConfigurator } from "@/components/PersonaConfigurator";
import { AdvisoryTabs } from "@/components/AdvisoryTabs";
import { LocationSelector } from "@/components/LocationSelector";
import { ErrorBoundary } from "@/components/ErrorBoundary";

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
