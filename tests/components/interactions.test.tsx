import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AdvisoryTabs } from "@/components/AdvisoryTabs";
import { AiChatPanel } from "@/components/AiChatPanel";
import { AqiOverview } from "@/components/AqiOverview";
import { ImpactBreakdown } from "@/components/ImpactBreakdown";
import { generateFallbackAdvisoryPlan } from "@/lib/domain/advisor";
import { sampleAqiContext, sampleProfile, sampleSnapshot } from "../fixtures";

afterEach(() => vi.restoreAllMocks());

const advisory = {
  engine: "rules" as const,
  engineBadge: "Live AQI + Decision Rules (AI not needed)",
  plan: generateFallbackAdvisoryPlan(sampleAqiContext, sampleProfile),
};

describe("AdvisoryTabs keyboard support (WAI-ARIA tabs pattern)", () => {
  it("moves selection with Arrow keys, Home and End, and regenerates on demand", async () => {
    const user = userEvent.setup();
    const onRegenerate = vi.fn();
    render(
      <AdvisoryTabs
        advisory={advisory}
        isLoading={false}
        error={null}
        onRegenerate={onRegenerate}
      />,
    );
    const [routine, iaq, alternatives] = screen.getAllByRole("tab");
    routine?.focus();
    await user.keyboard("{ArrowLeft}");
    expect(alternatives).toHaveAttribute("aria-selected", "true");
    expect(alternatives).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(routine).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{End}");
    expect(alternatives).toHaveFocus();
    await user.keyboard("{Home}");
    expect(routine).toHaveFocus();
    await user.keyboard("a");
    expect(routine).toHaveAttribute("aria-selected", "true");
    await user.click(iaq as HTMLElement);
    expect(screen.getByText(advisory.plan.iaqStrategy.ventilationRule)).toBeVisible();
    await user.click(screen.getByRole("button", { name: /Regenerate Plan/ }));
    expect(onRegenerate).toHaveBeenCalledOnce();
  });
});

describe("AiChatPanel", () => {
  it("disables input until live AQI exists", () => {
    render(<AiChatPanel aqi={null} profile={sampleProfile} aqiContext={null} />);
    expect(screen.getByRole("button", { name: "Ask" })).toBeDisabled();
    expect(screen.getByText(/city telemetry/)).toBeInTheDocument();
  });

  it("sends a quick prompt with history and shows server errors as alerts", async () => {
    const spy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        Response.json({ engine: "rules", engineBadge: "Rules", answer: "Wait for 02 PM." }),
      )
      .mockResolvedValueOnce(Response.json({ error: "Too many chat questions." }, { status: 429 }));
    const user = userEvent.setup();
    render(
      <AiChatPanel aqi={sampleSnapshot} profile={sampleProfile} aqiContext={sampleAqiContext} />,
    );
    await user.click(screen.getByRole("button", { name: /kids to play outside/ }));
    expect(await screen.findByText("Wait for 02 PM.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /indoor air hacks/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Too many chat questions.");
    const body = JSON.parse(String(spy.mock.calls[1]?.[1]?.body)) as { history: unknown[] };
    expect(body.history).toHaveLength(2);
  });

  it("clears typed text when a quick prompt is asked (pre-refactor behaviour)", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      Response.json({ engine: "rules", engineBadge: "Rules", answer: "Wait for 02 PM." }),
    );
    const user = userEvent.setup();
    render(
      <AiChatPanel aqi={sampleSnapshot} profile={sampleProfile} aqiContext={sampleAqiContext} />,
    );
    await user.type(screen.getByLabelText("Ask an air quality question"), "half typed");
    await user.click(screen.getByRole("button", { name: /kids to play outside/ }));
    expect(await screen.findByText("Wait for 02 PM.")).toBeInTheDocument();
    expect(screen.getByLabelText("Ask an air quality question")).toHaveValue("");
  });
});

describe("AqiOverview and ImpactBreakdown", () => {
  it("shows a refresh-in-progress state and calls refresh", async () => {
    const onRefresh = vi.fn();
    const { rerender } = render(
      <AqiOverview aqi={sampleSnapshot} isLoading={false} error={null} onRefresh={onRefresh} />,
    );
    await userEvent.setup().click(screen.getByRole("button", { name: "Refresh Live AQI" }));
    expect(onRefresh).toHaveBeenCalledOnce();
    rerender(<AqiOverview aqi={sampleSnapshot} isLoading error={null} onRefresh={onRefresh} />);
    expect(screen.getByRole("button", { name: "Refreshing..." })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  it("renders nothing until impact is computed", () => {
    const { container } = render(<ImpactBreakdown impact={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});
