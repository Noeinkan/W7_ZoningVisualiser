"use client";

import { MsoaRecord, LAYER_META, LayerVisibility } from "@/types";
import { getPciBand, getPremiumLabel } from "@/lib/pci";

type Props = {
  selected?: MsoaRecord;
};

function Bar({ value, max, colour }: { value: number; max: number; colour: string }) {
  const pct = Math.min((value / max) * 100, 100);
  return (
    <div className="bar-track">
      <div className="bar-fill" style={{ width: `${pct}%`, background: colour }} />
    </div>
  );
}

function PciBadge({ score }: { score: number }) {
  const band = getPciBand(score);
  const colour = band === "High" ? "#ef4444" : band === "Medium" ? "#f59e0b" : "#22c55e";
  return (
    <span className="badge" style={{ background: colour }}>{band} ({score})</span>
  );
}

const CONSTRAINT_ROWS: { key: keyof typeof LAYER_META; field: keyof MsoaRecord; max: number; suffix: string }[] = [
  { key: "greenBelt", field: "green_belt_pct", max: 100, suffix: "% area" },
  { key: "conservationArea", field: "conservation_area_pct", max: 100, suffix: "% area" },
  { key: "listedBuilding", field: "listed_buildings_density", max: 15, suffix: " per km\u00B2" },
  { key: "floodRiskZone", field: "flood_risk_pct", max: 100, suffix: "% area" },
  { key: "article4Direction", field: "article4_present", max: 1, suffix: "" },
  { key: "brownfieldLand", field: "brownfield_pct", max: 100, suffix: "% area" },
  { key: "aonb", field: "aonb_pct", max: 100, suffix: "% area" },
  { key: "nationalPark", field: "national_park_pct", max: 100, suffix: "% area" },
  { key: "sssi", field: "sssi_pct", max: 100, suffix: "% area" },
  { key: "scheduledMonument", field: "scheduled_monuments_density", max: 10, suffix: " per km\u00B2" },
  { key: "treePreservationZone", field: "tpo_density", max: 10, suffix: " per km\u00B2" },
  { key: "worldHeritageSite", field: "world_heritage_site_pct", max: 100, suffix: "% area" },
];

export function InspectPanel({ selected }: Props) {
  if (!selected) {
    return (
      <div className="card">
        <h3 style={{ margin: "0 0 0.25rem" }}>Area Inspector</h3>
        <p className="label">Click an MSOA on the map to inspect.</p>
      </div>
    );
  }

  return (
    <div className="card">
      <h3 style={{ margin: "0 0 0.1rem" }}>{selected.msoa_name}</h3>
      <p className="label" style={{ marginBottom: 8 }}>{selected.msoa_code}</p>

      <div className="stat-row">
        <span className="label">Median price</span>
        <span className="stat-value">£{Math.round(selected.median_price).toLocaleString()}</span>
      </div>

      <div className="stat-row">
        <span className="label">Planning Constraint Intensity</span>
        <PciBadge score={selected.pci_score} />
      </div>

      <div className="stat-row">
        <span className="label">Est. planning premium</span>
        <span className="stat-value">{getPremiumLabel(selected)}</span>
      </div>

      <h4 style={{ margin: "0.75rem 0 0.4rem", fontSize: "0.85rem" }}>Constraint Breakdown</h4>
      {CONSTRAINT_ROWS.map(({ key, field, max, suffix }) => {
        const raw = (selected[field] as number) ?? 0;
        if (raw === 0 && key !== "brownfieldLand") return null;
        const display = field === "article4_present" ? (raw ? "Yes" : "No") : `${raw}${suffix}`;
        return (
          <div key={key} style={{ marginBottom: 6 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.8rem" }}>
              <span style={{ color: LAYER_META[key].colour }}>{LAYER_META[key].label}</span>
              <span className="label">{display}</span>
            </div>
            <Bar value={raw} max={max} colour={LAYER_META[key].colour} />
          </div>
        );
      })}
    </div>
  );
}
