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

  it("clamps daily distance to 0–150 km and treats blank input as 0", () => {
    const onChange = vi.fn();
    render(<PersonaConfigurator profile={profile} onChange={onChange} />);
    const distance = screen.getByLabelText("Daily Round-Trip Distance (km)");
    fireEvent.change(distance, { target: { value: "999" } });
    expect(onChange).toHaveBeenLastCalledWith({ ...profile, dailyDistanceKm: 150 });
    fireEvent.change(distance, { target: { value: "" } });
    expect(onChange).toHaveBeenLastCalledWith({ ...profile, dailyDistanceKm: 0 });
    fireEvent.change(distance, { target: { value: "12.6" } });
    expect(onChange).toHaveBeenLastCalledWith({ ...profile, dailyDistanceKm: 13 });
  });
});
