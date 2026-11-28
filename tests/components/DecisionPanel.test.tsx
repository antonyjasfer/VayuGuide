import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { axe } from "vitest-axe";
import { DecisionPanel } from "@/components/DecisionPanel";
import { evaluateDecisions } from "@/lib/domain/decisions";
import { makeWindow } from "../fixtures";

const decision = evaluateDecisions({
  cpcbAqi: 250,
  category: "Poor",
  pm25: 112,
  persona: "family",
  sensitivity: "elderly_child",
  currentHourIst: 21,
  nextHoursMaxAqi: 345,
  nextHoursMinAqi: 300,
  safestWindow: makeWindow(14, 16, 258, 107),
  peakWindow: makeWindow(20, 23, 345, 162),
  ventilationWindow: makeWindow(14, 16, 258, 107),
  crossVentilationAdvised: false,
});

describe("DecisionPanel", () => {
  it("shows the verdict as text (not colour alone) with mask and window guidance", () => {
    render(<DecisionPanel decision={decision} />);
    expect(
      screen.getByRole("heading", { name: /right now for your household/i }),
    ).toBeInTheDocument();
    expect(screen.getByText("Avoid going outdoors")).toBeInTheDocument();
    expect(screen.getByText("Fitted N95 mask outdoors")).toBeInTheDocument();
    expect(screen.getAllByText("Keep windows shut")).toHaveLength(2);
  });

  it("lists every fired rule with the data behind it under 'Why this recommendation'", () => {
    render(<DecisionPanel decision={decision} />);
    const list = screen.getByRole("list", { name: /why this recommendation/i });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(decision.rules.length);
    expect(within(list).getByText("Sensitive household")).toBeInTheDocument();
    expect(within(list).getByText(/Persona family/)).toBeInTheDocument();
    expect(within(list).getByText("Peak-smog hour right now")).toBeInTheDocument();
  });

  it("renders a polite placeholder while live data loads", () => {
    render(<DecisionPanel decision={null} />);
    expect(screen.getByText(/waiting for live aqi/i)).toBeInTheDocument();
  });

  it("has no axe violations", async () => {
    const { container } = render(<DecisionPanel decision={decision} />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
