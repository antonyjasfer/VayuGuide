import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AdvisoryTabs } from "@/components/AdvisoryTabs";
import { AiChatPanel } from "@/components/AiChatPanel";
import { AqiOverview } from "@/components/AqiOverview";
import { LocationSelector } from "@/components/LocationSelector";
import { PersonaConfigurator } from "@/components/PersonaConfigurator";
import { generateFallbackAdvisoryPlan } from "@/lib/domain/advisor";
import { DEFAULT_PRESET } from "@/lib/presets";
import { sampleAqiContext, sampleProfile, sampleSnapshot } from "../fixtures";

afterEach(() => vi.restoreAllMocks());

const hindiProfile = { ...sampleProfile, language: "hi" as const };
const advisory = {
  engine: "fallback" as const,
  engineBadge: "Live AQI + Rule-Based Engine (Fallback)",
  plan: generateFallbackAdvisoryPlan(sampleAqiContext, hindiProfile),
};

describe("SC 3.1.2 language of parts", () => {
  it("marks Hindi advisory content with lang=hi", () => {
    render(
      <AdvisoryTabs
        advisory={advisory}
        isLoading={false}
        error={null}
        onRegenerate={vi.fn()}
        language="hi"
      />,
    );
    expect(screen.getByText(advisory.plan.headline)).toHaveAttribute("lang", "hi");
    for (const panel of screen.getAllByRole("tabpanel", { hidden: true })) {
      expect(panel).toHaveAttribute("lang", "hi");
    }
  });

  it("marks Hindi chat answers with lang=hi", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json({ engine: "rules", engineBadge: "Rules", answer: "घर के अंदर रहें।" }),
    );
    render(
      <AiChatPanel aqi={sampleSnapshot} profile={hindiProfile} aqiContext={sampleAqiContext} />,
    );
    await userEvent.setup().click(screen.getByRole("button", { name: /kids to play outside/ }));
    expect(await screen.findByText("घर के अंदर रहें।")).toHaveAttribute("lang", "hi");
  });
});

describe("SC 4.1.3 concise live regions", () => {
  it("does not make the whole telemetry panel or the plan panels live regions", () => {
    const { container: overview } = render(
      <AqiOverview aqi={sampleSnapshot} isLoading={false} error={null} onRefresh={vi.fn()} />,
    );
    expect(overview.querySelector("[aria-live]")).toBeNull();
    const { container: tabs } = render(
      <AdvisoryTabs
        advisory={advisory}
        isLoading={false}
        error={null}
        onRegenerate={vi.fn()}
        language="en"
      />,
    );
    expect(
      tabs.querySelector("[role=tabpanel][aria-live], [aria-live] [role=tabpanel]"),
    ).toBeNull();
  });

  it("announces plan updates with one short status line", () => {
    const { rerender } = render(
      <AdvisoryTabs advisory={null} isLoading error={null} onRegenerate={vi.fn()} language="en" />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Updating your advisory plan…");
    rerender(
      <AdvisoryTabs
        advisory={advisory}
        isLoading={false}
        error={null}
        onRegenerate={vi.fn()}
        language="en"
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Advisory plan ready.");
  });

  it("keeps the GPS status region mounted before it has text", () => {
    render(
      <LocationSelector
        activeLocation={DEFAULT_PRESET.location}
        activePresetId={null}
        isLoadingAqi={false}
        onSelectLocation={vi.fn()}
        onSelectPreset={vi.fn()}
      />,
    );
    expect(screen.getAllByRole("status")).toHaveLength(2);
  });
});

describe("SC 2.4.3 focus is not lost while busy", () => {
  it("keeps focus on Refresh and marks it aria-disabled instead of disabled", () => {
    render(<AqiOverview aqi={sampleSnapshot} isLoading error={null} onRefresh={vi.fn()} />);
    const button = screen.getByRole("button", { name: "Refreshing..." });
    expect(button).not.toBeDisabled();
    expect(button).toHaveAttribute("aria-disabled", "true");
  });

  it("ignores clicks on a busy Regenerate button without disabling it", async () => {
    const onRegenerate = vi.fn();
    render(
      <AdvisoryTabs
        advisory={advisory}
        isLoading
        error={null}
        onRegenerate={onRegenerate}
        language="en"
      />,
    );
    const button = screen.getByRole("button", { name: /Regenerate Plan/ });
    button.focus();
    await userEvent.setup().click(button);
    expect(onRegenerate).not.toHaveBeenCalled();
    expect(button).toHaveFocus();
    expect(button).toHaveAttribute("aria-disabled", "true");
  });

  it("keeps focus on a quick-prompt chip while the answer loads", async () => {
    let resolve: (r: Response) => void = () => undefined;
    vi.spyOn(globalThis, "fetch").mockImplementation(() => new Promise((r) => (resolve = r)));
    const user = userEvent.setup();
    render(
      <AiChatPanel aqi={sampleSnapshot} profile={sampleProfile} aqiContext={sampleAqiContext} />,
    );
    const chip = screen.getByRole("button", { name: /kids to play outside/ });
    await user.click(chip);
    expect(chip).toHaveFocus();
    expect(chip).toHaveAttribute("aria-disabled", "true");
    resolve(Response.json({ engine: "rules", engineBadge: "Rules", answer: "ok" }));
    expect(await screen.findByText("ok")).toBeInTheDocument();
  });
});

describe("SC 3.3.1 / 3.3.3 error identification", () => {
  it("lets the distance be cleared and explains out-of-range values instead of silently clamping", () => {
    const onChange = vi.fn();
    render(<PersonaConfigurator profile={sampleProfile} onChange={onChange} />);
    const distance = screen.getByLabelText("Daily Round-Trip Distance (km)");
    fireEvent.change(distance, { target: { value: "" } });
    expect(distance).toHaveValue(null);
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.change(distance, { target: { value: "999" } });
    expect(distance).toHaveAttribute("aria-invalid", "true");
    expect(distance).toHaveAccessibleDescription("Enter a distance from 0 to 150 km.");
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.change(distance, { target: { value: "12.6" } });
    expect(onChange).toHaveBeenLastCalledWith({ ...sampleProfile, dailyDistanceKm: 13 });
    expect(distance).toHaveAttribute("aria-invalid", "false");
  });

  it("links the chat error and character count to the question field", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json({ error: "Too many chat questions." }, { status: 429 }),
    );
    const user = userEvent.setup();
    render(
      <AiChatPanel aqi={sampleSnapshot} profile={sampleProfile} aqiContext={sampleAqiContext} />,
    );
    const input = screen.getByLabelText("Ask an air quality question");
    await user.type(input, "hello{Enter}");
    await screen.findByRole("alert");
    expect(input).toHaveAccessibleDescription(/Too many chat questions\./);
    await user.type(input, "abc");
    expect(input).toHaveAccessibleDescription(/3 of 500 characters/);
  });
});
