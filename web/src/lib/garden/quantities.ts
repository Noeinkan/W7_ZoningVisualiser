import { measure } from "./geometry";
import type { Element } from "./generate";
import type { RateKey, Zone } from "./model";

export type QuantifiedZone = { zone: Zone; elements: readonly Element[] };

export function quantities(zones: readonly QuantifiedZone[]) {
  const result = new Map<RateKey, number>();
  const add = (key: RateKey, amount: number) => result.set(key, (result.get(key) ?? 0) + amount);
  for (const { zone, elements } of zones) {
    const { area, perimeter } = measure(zone.outline);
    if (zone.material) add(zone.material, area);
    if (zone.edging) add("edging", perimeter);
    for (const element of elements) add(element.kind, 1);
  }
  return result;
}
