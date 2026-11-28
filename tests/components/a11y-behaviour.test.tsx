import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "vitest-axe";
import { AdvisoryTabs } from "@/components/AdvisoryTabs";
import { AqiHourlyChart } from "@/components/AqiHourlyChart";
import { LocationSelector } from "@/components/LocationSelector";
import { generateFallbackAdvisoryPlan } from "@/lib/domain/advisor";
import { DEFAULT_PRESET } from "@/lib/presets";
import { sampleAqiContext, sampleProfile, sampleSnapshot } from "../fixtures";

afterEach(() => vi.restoreAllMocks());

const advisory = {
  engine: "fallback" as const,
  engineBadge: "Live AQI + Rule-Based Engine (Fallback)",
  plan: generateFallbackAdvisoryPlan(sampleAqiContext, sampleProfile),
};

describe("LocationSelector", () => {
  it("returns focus to the search box after a suggestion is chosen", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json({
        results: [
          {
            id: 9,
            name: "Patna",
            state: "Bihar",
            country: "India",
            latitude: 25.59,
            longitude: 85.13,
            displayName: "Patna, Bihar",
          },
        ],
      }),
    );
    const onSelectLocation = vi.fn();
    const user = userEvent.setup();
    render(
      <LocationSelector
        activeLocation={DEFAULT_PRESET.location}
        activePresetId={null}
        isLoadingAqi={false}
        onSelectLocation={onSelectLocation}
        onSelectPreset={vi.fn()}
      />,
    );
    const search = screen.getByLabelText("Search any Indian city or town");
    await user.type(search, "Patna");
    await user.click(await screen.findByRole("button", { name: /Patna, Bihar/ }));
    expect(onSelectLocation).toHaveBeenCalledWith(expect.objectContaining({ name: "Patna" }));
    expect(search).toHaveFocus();
  });

  it("announces when a search finds nothing", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ results: [] }));
    const user = userEvent.setup();
    render(
      <LocationSelector
        activeLocation={DEFAULT_PRESET.location}
        activePresetId={null}
        isLoadingAqi={false}
        onSelectLocation={vi.fn()}
        onSelectPreset={vi.fn()}
      />,
    );
    await user.type(screen.getByLabelText("Search any Indian city or town"), "Zzzz");
    expect(await screen.findByText(/No Indian city matched/)).toBeInTheDocument();
  });
});

describe("AdvisoryTabs", () => {
  it("renders every tab panel so aria-controls always resolves; inactive ones are hidden", () => {
    render(
      <AdvisoryTabs advisory={advisory} isLoading={false} error={null} onRegenerate={vi.fn()} />,
    );
    for (const tab of screen.getAllByRole("tab")) {
      const panel = document.getElementById(tab.getAttribute("aria-controls") ?? "");
      expect(panel).not.toBeNull();
      expect(panel?.hidden).toBe(tab.getAttribute("aria-selected") !== "true");
    }
  });

  it("shows loading and error states accessibly", async () => {
    const { container, rerender } = render(
      <AdvisoryTabs advisory={null} isLoading error={null} onRegenerate={vi.fn()} />,
    );
    expect(screen.getByRole("button", { name: /Regenerate Plan/ })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(await axe(container)).toHaveNoViolations();
    rerender(
      <AdvisoryTabs
        advisory={null}
        isLoading={false}
        error="Unable to generate."
        onRegenerate={vi.fn()}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Unable to generate.");
  });
});

describe("AqiHourlyChart", () => {
  it("offers the forecast as a data table, not just a picture", () => {
    render(<AqiHourlyChart hourly={sampleSnapshot.hourly} windows={sampleSnapshot.windows} />);
    const table = screen.getByRole("table", { name: /hourly CPCB AQI forecast/i });
    expect(table.querySelectorAll("tbody tr")).toHaveLength(sampleSnapshot.hourly.length);
    expect(screen.getByRole("img", { name: /Safest outdoor window/ })).toBeInTheDocument();
  });

  it("renders nothing without forecast points", () => {
    const { container } = render(<AqiHourlyChart hourly={[]} windows={sampleSnapshot.windows} />);
    expect(container).toBeEmptyDOMElement();
  });
});
