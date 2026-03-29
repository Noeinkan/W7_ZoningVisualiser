"use client";

import { useMemo, useState } from "react";
import { MsoaRecord, LAYER_META, LayerVisibility } from "@/types";
import { computeWhatIf } from "@/lib/pci";

type Props = {
  selected?: MsoaRecord;
  comparables: MsoaRecord[];
};

function PremiumBar({ low, high, label }: { low: number; high: number; label?: string }) {
  return (
    <div style={{ position: "relative", height: 22, background: "#1e293b", borderRadius: 6, overflow: "hidden", margin: "6px 0" }}>
      <div
        style={{
          position: "absolute",
          left: `${Math.min(low, 100)}%`,
          width: `${Math.min(high - low, 100)}%`,
          height: "100%",
          background: "linear-gradient(90deg, #f59e0b, #ef4444)",
          borderRadius: 4,
        }}
      />
      <span style={{ position: "absolute", left: "50%", top: 2, transform: "translateX(-50%)", fontSize: "0.75rem", fontWeight: 600 }}>
        {label ?? `${low}% \u2013 ${high}%`}
      </span>
    </div>
  );
}

const WHAT_IF_LAYERS: { key: keyof LayerVisibility; label: string }[] = [
  { key: "greenBelt", label: "Green Belt" },
  { key: "conservationArea", label: "Conservation Areas" },
  { key: "listedBuilding", label: "Listed Buildings" },
  { key: "article4Direction", label: "Article 4 Directions" },
  { key: "floodRiskZone", label: "Flood Risk Zones" },
  { key: "brownfieldLand", label: "Brownfield Land" },
  { key: "aonb", label: "AONB / National Landscape" },
  { key: "nationalPark", label: "National Parks" },
  { key: "sssi", label: "SSSI" },
  { key: "scheduledMonument", label: "Scheduled Monuments" },
  { key: "treePreservationZone", label: "Tree Preservation" },
  { key: "worldHeritageSite", label: "World Heritage Sites" },
];

export function Calculator({ selected, comparables }: Props) {
  const [whatIfOpen, setWhatIfOpen] = useState(false);
  const [disabled, setDisabled] = useState<Set<keyof LayerVisibility>>(new Set());

  const whatIf = useMemo(() => {
    if (!selected || disabled.size === 0) return null;
    return computeWhatIf(selected, disabled);
  }, [selected, disabled]);

  const toggleLayer = (key: keyof LayerVisibility) => {
    setDisabled((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  if (!selected) {
    return (
      <div className="card">
        <h3 style={{ margin: "0 0 0.25rem" }}>Regulatory Cost Calculator</h3>
        <p className="label">Select an MSOA to estimate how much planning constraints add to local house prices.</p>
      </div>
    );
  }

  const priceHigh = Math.round(
    selected.median_price * (1 - selected.regulatory_premium_high_pct / 100)
  );
  const priceLow = Math.round(
    selected.median_price * (1 - selected.regulatory_premium_low_pct / 100)
  );

  return (
    <div className="card">
      <h3 style={{ margin: "0 0 0.5rem" }}>Regulatory Cost Calculator</h3>

      <div className="stat-row">
        <span className="label">Current median price</span>
        <span className="stat-value">£{Math.round(selected.median_price).toLocaleString()}</span>
      </div>

      <p className="label" style={{ margin: "0.5rem 0 0.15rem" }}>Estimated planning premium</p>
      <PremiumBar low={selected.regulatory_premium_low_pct} high={selected.regulatory_premium_high_pct} />

      <div className="stat-row" style={{ marginTop: 4 }}>
        <span className="label">Price without constraints</span>
        <span className="stat-value">£{priceHigh.toLocaleString()} &ndash; £{priceLow.toLocaleString()}</span>
      </div>

      {/* What-if simulator */}
      <details
        open={whatIfOpen}
        onToggle={(e) => setWhatIfOpen((e.target as HTMLDetailsElement).open)}
        style={{ marginTop: 12 }}
      >
        <summary style={{ cursor: "pointer", fontSize: "0.85rem", color: "#60a5fa", fontWeight: 600 }}>
          What if constraints were removed?
        </summary>
        <div style={{ marginTop: 8 }}>
          <p className="label" style={{ marginBottom: 6 }}>
            Toggle off constraints to see the estimated price impact:
          </p>
          <div style={{ display: "grid", gap: 3 }}>
            {WHAT_IF_LAYERS.map(({ key, label }) => (
              <label key={key} className="layer-toggle" style={{ fontSize: "0.8rem" }}>
                <input
                  type="checkbox"
                  checked={!disabled.has(key)}
                  onChange={() => toggleLayer(key)}
                />
                <span className="dot" style={{ background: LAYER_META[key].colour }} />
                {label}
              </label>
            ))}
          </div>
          {whatIf && (
            <div style={{ marginTop: 10, padding: "8px 10px", background: "#0f172a", borderRadius: 8 }}>
              <div className="stat-row">
                <span className="label">Adjusted PCI</span>
                <span className="stat-value">{whatIf.originalPci} &rarr; {whatIf.adjustedPci}</span>
              </div>
              <p className="label" style={{ margin: "4px 0 2px" }}>Adjusted premium</p>
              <PremiumBar low={whatIf.adjustedPremiumLow} high={whatIf.adjustedPremiumHigh} />
              <div className="stat-row" style={{ marginTop: 4 }}>
                <span className="label">Est. counterfactual price</span>
                <span className="stat-value" style={{ color: "#22c55e" }}>
                  £{whatIf.counterfactualPriceLow.toLocaleString()} &ndash; £{whatIf.counterfactualPriceHigh.toLocaleString()}
                </span>
              </div>
              {whatIf.removedContributions.length > 0 && (
                <div style={{ marginTop: 6 }}>
                  <p className="label">Removed constraint impact:</p>
                  {whatIf.removedContributions.map((c) => (
                    <div key={c.label} style={{ display: "flex", justifyContent: "space-between", fontSize: "0.78rem", color: "#94a3b8" }}>
                      <span>{c.label}</span>
                      <span>-{c.value.toFixed(1)} PCI pts</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </details>

      <details style={{ marginTop: 12 }}>
        <summary style={{ cursor: "pointer", fontSize: "0.85rem", color: "#60a5fa" }}>How is this calculated?</summary>
        <div className="label" style={{ marginTop: 6, lineHeight: 1.5 }}>
          <p>
            The estimate is based on the <strong>Planning Constraint Intensity (PCI)</strong> score,
            which combines twelve measurable constraint layers&mdash;Green Belt, conservation areas,
            AONB/National Landscapes, National Parks, listed building density, SSSI coverage,
            Article 4 directions, scheduled monuments, tree preservation orders, flood risk,
            world heritage sites, and brownfield availability&mdash;into a single 0&ndash;100 index.
          </p>
          <p>
            Weights are derived via OLS regression of log(median price) on constraint variables
            when sufficient data is available, falling back to expert-calibrated defaults.
            The premium range maps PCI to an estimated price uplift calibrated against
            Hilber &amp; Vermeulen (2016, <em>Economic Journal</em>), who found that
            regulatory constraints roughly doubled real house price growth in England
            between 1974 and 2008.
          </p>
          <p>
            This is a <strong>directional estimate</strong>, not a causal prediction.
            Actual prices depend on demand, amenities, transport links, and many factors
            beyond planning constraints.
          </p>
        </div>
      </details>

      {comparables.length > 0 && (
        <>
          <h4 style={{ margin: "0.75rem 0 0.35rem", fontSize: "0.85rem" }}>Lower-constraint comparables</h4>
          <div style={{ maxHeight: 160, overflowY: "auto" }}>
            {comparables.slice(0, 5).map((c) => (
              <div key={c.msoa_code} className="comparable-row">
                <span>{c.msoa_name}</span>
                <span className="label">PCI {c.pci_score} &middot; £{Math.round(c.median_price).toLocaleString()}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
