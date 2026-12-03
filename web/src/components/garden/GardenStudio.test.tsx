import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GardenStudio } from "./GardenStudio";

vi.mock("./IsometricGarden", () => ({ IsometricGarden: () => <div role="img" aria-label="Isometric garden" /> }));

beforeEach(() => {
  window.localStorage.clear();
  vi.spyOn(window, "confirm").mockReturnValue(true);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("garden editor", () => {
  it("updates a live concept and applies it to the measured editor", () => {
    render(<GardenStudio />);
    const generator = screen.getByRole("region", { name: "Live garden generator" });
    const estimate = within(generator).getByText("Indicative cost").nextElementSibling;
    const initial = estimate?.textContent;
    fireEvent.click(within(generator).getByRole("button", { name: "Wildlife garden" }));
    expect(estimate?.textContent).not.toBe(initial);
    fireEvent.click(within(generator).getByRole("button", { name: "Plan" }));
    fireEvent.click(within(generator).getByRole("button", { name: "Apply layout" }));
    expect(screen.getByLabelText("Plan measurements")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Live garden generator" })).not.toBeInTheDocument();
    cleanup();
    render(<GardenStudio />);
    expect(screen.getByRole("button", { name: "Wildlife garden" })).toHaveAttribute("aria-pressed", "true");
  });
  it("changes plant quantities and unit rates from the inspector", () => {
    render(<GardenStudio initialView="edit" />);
    const metrics = screen.getByLabelText("Plan measurements");
    const before = metrics.textContent;
    fireEvent.change(screen.getByRole("slider"), { target: { value: "0" } });
    expect(metrics.textContent).not.toBe(before);
    fireEvent.click(screen.getByRole("button", { name: "View estimate" }));
    const total = screen.getByText("Estimate total").nextElementSibling;
    const beforeCost = total?.textContent;
    fireEvent.change(screen.getByRole("spinbutton", { name: "Rolled turf unit rate" }), { target: { value: "145" } });
    expect(total?.textContent).not.toBe(beforeCost);
  });

  it("starts a blank plan, sets a measured boundary and draws a new zone with the keyboard", () => {
    render(<GardenStudio initialView="edit" />);
    fireEvent.click(screen.getByRole("button", { name: "New plan" }));
    fireEvent.change(screen.getByRole("spinbutton", { name: "Width (m)" }), { target: { value: "10" } });
    fireEvent.change(screen.getByRole("spinbutton", { name: "Depth (m)" }), { target: { value: "8" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply dimensions" }));
    expect(within(screen.getByLabelText("Plan measurements")).getAllByText("80 m²")).toHaveLength(2);

    fireEvent.change(screen.getByLabelText("Zone type"), { target: { value: "patio" } });
    fireEvent.click(screen.getByRole("button", { name: "Draw zone" }));
    const plan = screen.getByRole("group", { name: /site plan drawing/i });
    fireEvent.keyDown(plan, { key: "Enter" });
    fireEvent.keyDown(plan, { key: "ArrowLeft", shiftKey: true });
    fireEvent.keyDown(plan, { key: "Enter" });
    fireEvent.keyDown(plan, { key: "ArrowUp", shiftKey: true });
    fireEvent.keyDown(plan, { key: "Enter" });
    fireEvent.click(screen.getByRole("button", { name: "Finish outline" }));
    expect(within(screen.getByRole("button", { name: /patio/i })).getByText("2 m²")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "View estimate" }));
    expect(screen.getByText("Concrete paving")).toBeInTheDocument();
    expect(screen.getByText("£165.00")).toBeInTheDocument();
  });
});
