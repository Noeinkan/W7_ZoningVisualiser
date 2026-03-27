"use client";

import { choroplethStops, pciStops } from "@/lib/colours";

function fmt(n: number) {
  if (n >= 1_000_000) return `£${(n / 1_000_000).toFixed(1)}M`;
  return `£${(n / 1_000).toFixed(0)}k`;
}

type Props = {
  colourMode: "price" | "pci";
};

export function Legend({ colourMode }: Props) {
  const stops = colourMode === "price" ? choroplethStops : pciStops;
  return (
    <div className="card">
      <h3 style={{ margin: "0 0 0.5rem" }}>
        {colourMode === "price" ? "Median House Price" : "PCI Score"}
      </h3>
      <div style={{ display: "flex", gap: 2, height: 14, borderRadius: 4, overflow: "hidden" }}>
        {stops.map(([, colour], i) => (
          <div key={i} style={{ flex: 1, background: colour }} />
        ))}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4 }}>
        <span className="label">
          {colourMode === "price" ? fmt(stops[0][0]) : `${stops[0][0]}`}
        </span>
        <span className="label">
          {colourMode === "price" ? fmt(stops[stops.length - 1][0]) : `${stops[stops.length - 1][0]}`}
        </span>
      </div>
    </div>
  );
}
