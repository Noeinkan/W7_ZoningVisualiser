"use client";

import { LayerVisibility, LAYER_META } from "@/types";

type Props = {
  visibility: LayerVisibility;
  onChange: (next: LayerVisibility) => void;
  colourMode: "price" | "pci";
  onColourModeChange: (mode: "price" | "pci") => void;
};

export function LayerControls({ visibility, onChange, colourMode, onColourModeChange }: Props) {
  const toggle = (key: keyof LayerVisibility) => {
    onChange({ ...visibility, [key]: !visibility[key] });
  };

  return (
    <div className="card">
      <h3 style={{ margin: "0 0 0.5rem" }}>Constraint Layers</h3>
      <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
        <button
          className="btn"
          style={{ opacity: colourMode === "price" ? 1 : 0.65 }}
          onClick={() => onColourModeChange("price")}
        >
          Colour by Price
        </button>
        <button
          className="btn"
          style={{ opacity: colourMode === "pci" ? 1 : 0.65 }}
          onClick={() => onColourModeChange("pci")}
        >
          Colour by PCI
        </button>
      </div>
      <div className="controls">
        {(Object.keys(LAYER_META) as (keyof LayerVisibility)[]).map((key) => {
          const meta = LAYER_META[key];
          return (
            <label key={key} className="layer-toggle">
              <input
                type="checkbox"
                checked={visibility[key]}
                onChange={() => toggle(key)}
              />
              <span className="dot" style={{ background: meta.colour }} />
              {meta.label}
            </label>
          );
        })}
      </div>
    </div>
  );
}
