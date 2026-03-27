"use client";

import { MsoaRecord } from "@/types";

type Props = {
  selected?: MsoaRecord;
  comparables: MsoaRecord[];
};

function PremiumBar({ low, high }: { low: number; high: number }) {
  return (
    <div style={{ position: "relative", height: 22, background: "#1e293b", borderRadius: 6, overflow: "hidden", margin: "6px 0" }}>
      <div
        style={{
          position: "absolute",
          left: `${low}%`,
          width: `${high - low}%`,
          height: "100%",
          background: "linear-gradient(90deg, #f59e0b, #ef4444)",
          borderRadius: 4,
        }}
      />
      <span style={{ position: "absolute", left: "50%", top: 2, transform: "translateX(-50%)", fontSize: "0.75rem", fontWeight: 600 }}>
        {low}% &ndash; {high}%
      </span>
    </div>
  );
}

export function Calculator({ selected, comparables }: Props) {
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

      <details style={{ marginTop: 12 }}>
        <summary style={{ cursor: "pointer", fontSize: "0.85rem", color: "#60a5fa" }}>How is this calculated?</summary>
        <div className="label" style={{ marginTop: 6, lineHeight: 1.5 }}>
          <p>
            The estimate is based on the <strong>Planning Constraint Intensity (PCI)</strong> score,
            which combines six measurable constraint layers&mdash;Green Belt coverage, conservation
            area extent, listed building density, Article 4 directions, flood risk, and brownfield
            availability&mdash;into a single 0&ndash;100 index, weighted by academic evidence of
            each constraint&rsquo;s relative effect on housing supply.
          </p>
          <p>
            The premium range maps PCI to an estimated price uplift calibrated against
            Hilber &amp; Vermeulen (2016, <em>Economic Journal</em>), who found that
            regulatory constraints roughly doubled real house price growth in England
            between 1974 and 2008. Their regional estimates show the most constrained
            areas (South East) would see prices ~25&ndash;30% lower under the least
            restrictive regime (North East).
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
