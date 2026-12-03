import { extras, materials } from "./model";
import type { RateKey } from "./model";

export const rateBook = {
  ...Object.fromEntries(Object.entries(materials).map(([key, value]) => [key, { ...value, unit: "m²" }])),
  ...extras,
} as Record<RateKey, { label: string; unit: string; rate: number }>;

export type Rates = Partial<Record<RateKey, number>>;

export function estimate(quantities: ReadonlyMap<RateKey, number>, rates: Rates, allowancePercent: number) {
  const round = (amount: number) => Math.round((amount + Number.EPSILON) * 100) / 100;
  const lines = [...quantities].map(([key, quantity]) => {
    const item = rateBook[key];
    const rate = rates[key] ?? item.rate;
    return { key, label: item.label, unit: item.unit, quantity, rate, amount: round(quantity * rate) };
  });
  const subtotal = round(lines.reduce((total, line) => total + line.amount, 0));
  const allowance = round(subtotal * allowancePercent / 100);
  return { lines, subtotal, allowance, total: round(subtotal + allowance) };
}
