import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "vitest-axe";
import { VayuGuideWorkspace } from "@/components/VayuGuideWorkspace";
import { generateFallbackAdvisoryPlan } from "@/lib/domain/advisor";
import { sampleAqiContext, sampleProfile, sampleSnapshot } from "../fixtures";

const plan = generateFallbackAdvisoryPlan(sampleAqiContext, sampleProfile);

function mockApi(overrides: { aqi?: () => Response } = {}) {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const url = String(input);
    if (url.startsWith("/api/aqi")) return overrides.aqi?.() ?? Response.json(sampleSnapshot);
    if (url.startsWith("/api/recommendations")) {
      return Response.json({ engine: "gemini", engineBadge: "Live AQI + Gemini 2.5 Flash", plan });
    }
    if (url.startsWith("/api/chat")) {
      return Response.json({
        engine: "gemini",
        engineBadge: "Live AQI + Gemini 2.5 Flash",
        answer: "Stay in during 08 PM.",
      });
    }
    return Response.json({ results: [] });
  });
}

afterEach(() => vi.restoreAllMocks());

describe("VayuGuideWorkspace", () => {
  it("is accessible while loading", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(() => new Promise(() => undefined));
    const { container } = render(<VayuGuideWorkspace />);
    expect(screen.getByText(/Loading live Indian CPCB AQI readings/i)).toBeInTheDocument();
    expect(screen.getByText(/Loading live AQI for New Delhi/)).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("renders live AQI, the decision, impact and advisory plan, and announces the update", async () => {
    mockApi();
    const { container } = render(<VayuGuideWorkspace />);
    expect(await screen.findByText(/CPCB AQI 318 · Very Poor/)).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /right now for your household/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Quantified Health/i })).toBeInTheDocument();
    expect(await screen.findByText(plan.headline)).toBeInTheDocument();
    expect(screen.getByText("Live AQI + Gemini 2.5 Flash")).toBeInTheDocument();
    expect(screen.getAllByRole("status")[0]).toHaveTextContent(
      "Live AQI for New Delhi: 318, Very Poor.",
    );
    expect(await axe(container)).toHaveNoViolations();
  });

  it("shows the server's error as an alert and stays accessible", async () => {
    mockApi({
      aqi: () =>
        Response.json({ error: "Live AQI service is temporarily unavailable." }, { status: 502 }),
    });
    const { container } = render(<VayuGuideWorkspace />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Live AQI service is temporarily unavailable.",
    );
    expect(await axe(container)).toHaveNoViolations();
  });

  it("answers chat questions in a polite log and keeps focus in the input", async () => {
    mockApi();
    const user = userEvent.setup();
    const { container } = render(<VayuGuideWorkspace />);
    await screen.findByText(/CPCB AQI 318 · Very Poor/);
    const input = await screen.findByLabelText("Ask an air quality question");
    await user.type(input, "Is cooking smoke bad?{Enter}");
    const log = await screen.findByRole("log");
    expect(await within(log).findByText("Stay in during 08 PM.")).toBeInTheDocument();
    expect(input).toHaveFocus();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("switches city via a preset and refetches", async () => {
    const spy = mockApi();
    const user = userEvent.setup();
    render(<VayuGuideWorkspace />);
    await screen.findByText(/CPCB AQI 318 · Very Poor/);
    await user.click(screen.getByRole("button", { name: /Hyderabad/ }));
    await waitFor(() =>
      expect(spy.mock.calls.some(([url]) => String(url).includes("city=Hyderabad"))).toBe(true),
    );
    expect(screen.getByRole("button", { name: /Hyderabad/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });
});
