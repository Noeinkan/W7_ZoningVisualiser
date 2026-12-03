import { bounds, clearance, locate } from "./geometry";
import type { Point } from "./geometry";
import { canGenerate } from "./model";
import type { Zone } from "./model";

export type Element = { point: Point; kind: "tree" | "shrub" | "bench" };

function randomAt(column: number, row: number, seed: number) {
  let value = Math.imul(column + 374761393, 668265263) ^ Math.imul(row + 1274126177, 1597334677) ^ seed;
  value = Math.imul(value ^ (value >>> 15), 2246822519);
  return ((value ^ (value >>> 13)) >>> 0) / 4294967296;
}

const MAX_ELEMENTS = 750;

export function generate(zone: Zone): { elements: Element[]; capped: boolean } {
  const elements: Element[] = [];
  if (zone.density <= 0 || !canGenerate(zone.type)) return { elements, capped: false };
  const { minX, minY, width, depth } = bounds(zone.outline);
  const natural = zone.pattern === "natural";
  // Natural offsets are at most 1/8 of the pitch, so adjacent centres still respect spacing.
  const pitch = Math.max(1, zone.spacing) / (natural ? 0.75 : 1);
  for (let row = 0; (row + 0.5) * pitch < depth; row++) {
    for (let column = 0; (column + 0.5) * pitch < width; column++) {
      if (randomAt(column, row, zone.seed) >= zone.density / 100) continue;
      const jitterX = natural ? (randomAt(column, row, zone.seed + 101) - 0.5) / 4 : 0;
      const jitterY = natural ? (randomAt(column, row, zone.seed + 237) - 0.5) / 4 : 0;
      const point = {
        x: minX + (column + 0.5 + jitterX) * pitch,
        y: minY + (row + 0.5 + jitterY) * pitch,
      };
      if (locate(point, zone.outline) !== "inside" || clearance(point, zone.outline) < 0.5) continue;
      if (elements.length === MAX_ELEMENTS) return { elements, capped: true };
      const kind = zone.type !== "planting" ? "bench" :
        randomAt(column, row, zone.seed + 593) < zone.treeShare / 100 ? "tree" : "shrub";
      elements.push({ point, kind });
    }
  }
  return { elements, capped: false };
}
