"use client";

import type { estimate } from "@/lib/garden/costs";
import type { RateKey } from "@/lib/garden/model";
import { money, number, NumericInput } from "./controls";

export function CostPanel({ costs, allowance, onRate, onAllowance }: {
  costs: ReturnType<typeof estimate>;
  allowance: number;
  onRate: (key: RateKey, value: number) => void;
  onAllowance: (value: number) => void;
}) {
  return (
    <div className="garden-cost-panel">
      <div className="garden-section-heading">
        <h2>Quantity take-off</h2>
        <p>Illustrative GBP rates. Edit each rate to use your own pricing.</p>
      </div>
      {costs.lines.length ? <ul className="garden-cost-lines">
        {costs.lines.map((line) => <li key={line.key}>
          <div><strong>{line.label}</strong><span>{number(line.quantity)} {line.unit}</span></div>
          <label>£ / {line.unit}
            <NumericInput label={`${line.label} unit rate`} value={line.rate} min={0} max={100000}
              step={0.01} onChange={(rate) => onRate(line.key, rate)} />
          </label>
          <strong>{money(line.amount, true)}</strong>
        </li>)}
      </ul> : <p className="garden-hint">Add a proposed zone to start the estimate.</p>}
      <dl className="garden-totals">
        <div><dt>Subtotal</dt><dd>{money(costs.subtotal, true)}</dd></div>
        <div><dt><label>Allowance (%)
          <NumericInput label="Allowance (%)" value={allowance} min={0} max={100} step={1} onChange={onAllowance} />
        </label></dt><dd>{money(costs.allowance, true)}</dd></div>
        <div className="garden-total"><dt>Estimate total</dt><dd>{money(costs.total, true)}</dd></div>
      </dl>
      <p className="garden-hint">Concept estimate, excl. VAT. Ground conditions, access, drainage and utilities need survey verification.</p>
    </div>
  );
}
