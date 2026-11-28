import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { axe } from "vitest-axe";
import HomePage from "@/app/page";

describe("HomePage", () => {
  it("renders the landmark structure with a skip link and section navigation", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(() => new Promise(() => undefined));
    const { container } = render(<HomePage />);
    expect(screen.getByRole("link", { name: "Skip to main content" })).toHaveAttribute(
      "href",
      "#main-content",
    );
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("VayuGuide");
    expect(screen.getByRole("navigation", { name: "Primary sections" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Why" })).toHaveAttribute("href", "#decision-heading");
    expect(screen.getByRole("main")).toBeInTheDocument();
    expect(screen.getByRole("contentinfo")).toHaveTextContent(
      /does not replace emergency medical care/,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
