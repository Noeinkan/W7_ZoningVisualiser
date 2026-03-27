"use client";

import { choroplethStops } from "@/lib/colours";

function fmt(n: number) {
  if (n >= 1_000_000) return `£${(n / 1_000_000).toFixed(1)}M`;
  return `£${(n / 1_000).toFixed(0)}k`;
}

export function Legend() {
  return (
    <div className="card">
      <h3 style={{ margin: "0 0 0.5rem" }}>Median House Price</h3>
      <div style={{ display: "flex", gap: 2, height: 14, borderRadius: 4, overflow: "hidden" }}>
        {choroplethStops.map(([, colour], i) => (
          <div key={i} style={{ flex: 1, background: colour }} />
        ))}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4 }}>
        <span className="label">{fmt(choroplethStops[0][0])}</span>
        <span className="label">{fmt(choroplethStops[choroplethStops.length - 1][0])}</span>
      </div>
    </div>
  );
}
