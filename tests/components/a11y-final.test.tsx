import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import { ForecastTable } from "@/components/chart/ForecastTable";
import { ChatForm } from "@/components/chat/ChatForm";

describe("final WCAG 2.2 fixes", () => {
  it("forecast table scroll region is keyboard-focusable and axe-clean (2.1.1)", async () => {
    const { container } = render(<ForecastTable hourly={[]} />);
    const region = screen.getByRole("region", { name: "Hourly forecast table", hidden: true });
    expect(region).toHaveAttribute("tabindex", "0");
    expect(await axe(container)).toHaveNoViolations();
  });

  it("chat input is marked invalid only while an error is shown (3.3.1)", async () => {
    const props = { canAsk: true, isSending: false, onAsk: vi.fn() };
    const { rerender, container } = render(<ChatForm {...props} error={null} />);
    const input = screen.getByLabelText("Ask an air quality question");
    expect(input).not.toHaveAttribute("aria-invalid");
    rerender(<ChatForm {...props} error="Service busy" />);
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input.getAttribute("aria-describedby")).toContain(screen.getByRole("alert").id);
    expect(await axe(container)).toHaveNoViolations();
  });
});
