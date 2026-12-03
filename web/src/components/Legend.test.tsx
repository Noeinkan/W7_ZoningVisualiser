import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Legend } from "./Legend";

describe("Legend", () => {
  it("renders price legend by default mode", () => {
    render(<Legend colourMode="price" />);
    expect(screen.getByText("Median House Price")).toBeInTheDocument();
  });

  it("renders pci legend in pci mode", () => {
    render(<Legend colourMode="pci" />);
    expect(screen.getByText("PCI Score")).toBeInTheDocument();
  });
});
