import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PersonaConfigurator } from "@/components/PersonaConfigurator";
import { DEFAULT_PRESET } from "@/lib/presets";

const profile = DEFAULT_PRESET.profile;

describe("PersonaConfigurator", () => {
  it.each([
    ["Primary Commute Mode", "transit", { commuteMode: "transit" }],
    ["Home Purifier Status", "diy", { purifierStatus: "diy" }],
    ["Respiratory Sensitivity", "asthma", { sensitivity: "asthma" }],
    ["Advisory Language", "hi", { language: "hi" }],
  ])("emits a typed profile update when %s changes", async (label, value, expected) => {
    const onChange = vi.fn();
    render(<PersonaConfigurator profile={profile} onChange={onChange} />);
    await userEvent.setup().selectOptions(screen.getByLabelText(label), value);
    expect(onChange).toHaveBeenCalledWith({ ...profile, ...expected });
  });

  it("accepts in-range distances (rounded) and reports invalid ones without updating", () => {
    const onChange = vi.fn();
    render(<PersonaConfigurator profile={profile} onChange={onChange} />);
    const distance = screen.getByLabelText("Daily Round-Trip Distance (km)");
    fireEvent.change(distance, { target: { value: "-3" } });
    expect(screen.getByText("Enter a distance from 0 to 150 km.")).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.change(distance, { target: { value: "0" } });
    expect(onChange).toHaveBeenLastCalledWith({ ...profile, dailyDistanceKm: 0 });
  });

  it("re-syncs the field when the profile changes externally (e.g. a preset)", () => {
    const { rerender } = render(<PersonaConfigurator profile={profile} onChange={vi.fn()} />);
    rerender(
      <PersonaConfigurator profile={{ ...profile, dailyDistanceKm: 60 }} onChange={vi.fn()} />,
    );
    expect(screen.getByLabelText("Daily Round-Trip Distance (km)")).toHaveValue(60);
  });
});
