import { describe, expect, it } from "vitest";
import { estimate } from "./costs";
import { generate } from "./generate";
import { clearance, contains, locate, measure, overlaps, rectangle, validatePolygon } from "./geometry";
import { createZone, exampleBoundary, exampleZones, validateZone } from "./model";
import { example, restore } from "./project";
import { quantities } from "./quantities";

const outline = (...coordinates: [number, number][]) => coordinates.map(([x, y]) => ({ x, y }));
const concave = outline([0, 0], [12, 0], [12, 10], [7, 10], [7, 4], [5, 4], [5, 10], [0, 10]);

describe("site geometry", () => {
  it("measures metres for clockwise or anticlockwise outlines", () => {
    expect(measure(concave)).toEqual({ minX: 0, minY: 0, width: 12, depth: 10, area: 108, perimeter: 56 });
    expect(measure([...concave].reverse()).area).toBe(108);
  });

  it("rejects crossing, doubled-back and zero-area outlines", () => {
    expect(validatePolygon(outline([0, 0], [8, 8], [0, 8], [8, 0]))).toMatch(/cross/);
    expect(validatePolygon(outline([0, 0], [5, 0], [3, 0], [3, 4]))).toMatch(/double back/);
    expect(validatePolygon(rectangle(0, 0, 0, 5))).toBeDefined();
  });

  it("rejects a zone bridging a notch even when its corners are all in the site", () => {
    const bridge = rectangle(2, 3, 8, 3);
    expect(bridge.every((point) => locate(point, concave) === "inside")).toBe(true);
    expect(contains(concave, bridge)).toBe(false);
    const narrowBridge = outline([2, 4], [5, 4], [7, 4], [10, 4], [10, 6], [2, 6]);
    expect(contains(concave, narrowBridge)).toBe(false);
    expect(contains(concave, rectangle(0, 4, 5, 6))).toBe(true);
  });

  it("permits shared edges and corners but rejects overlap and duplicate outlines", () => {
    const first = rectangle(0, 0, 4, 4);
    expect(overlaps(first, rectangle(4, 1, 2, 2))).toBe(false);
    expect(overlaps(first, rectangle(4, 4, 2, 2))).toBe(false);
    expect(overlaps(first, rectangle(2, 0, 4, 4))).toBe(true);
    expect(overlaps(first, rectangle(1, 1, 2, 2))).toBe(true);
    expect(overlaps(first, [...first].reverse())).toBe(true);
    expect(overlaps(first, rectangle(3, -1, 2, 6))).toBe(true);
  });

  it("keeps the example clear of zone conflicts and within the site", () => {
    for (const [index, zone] of exampleZones.entries()) {
      expect(validateZone(zone.outline, exampleBoundary, exampleZones.slice(0, index))).toBeUndefined();
    }
  });
});

describe("procedural take-off and estimate", () => {
  const planting = { ...createZone("bed", "planting", concave), treeShare: 100, density: 100, spacing: 2 };

  it("places repeatable elements with boundary clearance and minimum spacing", () => {
    const { elements } = generate(planting);
    expect(elements.length).toBeGreaterThan(3);
    expect(elements).toEqual(generate(planting).elements);
    expect(elements).not.toEqual(generate({ ...planting, seed: 55 }).elements);
    for (const [index, { point, kind }] of elements.entries()) {
      expect(kind).toBe("tree");
      expect(locate(point, concave)).toBe("inside");
      expect(clearance(point, concave)).toBeGreaterThanOrEqual(0.5);
      for (const previous of elements.slice(0, index)) {
        expect(Math.hypot(point.x - previous.point.x, point.y - previous.point.y)).toBeGreaterThanOrEqual(2 - 1e-8);
      }
    }
    expect(generate({ ...planting, density: 0 }).elements).toHaveLength(0);
    expect(generate({ ...planting, spacing: 4 }).elements.length).toBeLessThan(elements.length);
  });

  it("derives measured surfaces, perimeter edging, and placed counts before applying rates", () => {
    const lawn = { ...createZone("lawn", "lawn", rectangle(0, 0, 4, 6)), edging: true };
    const retained = createZone("retain", "retained", rectangle(0, 0, 10, 10));
    const plantingItems = generate(planting).elements;
    const result = quantities([
      { zone: lawn, elements: [] },
      { zone: retained, elements: generate(retained).elements },
      { zone: planting, elements: plantingItems },
    ]);
    expect([...result]).toEqual([["turf", 24], ["edging", 20], ["mulch", 108], ["tree", plantingItems.length]]);
    const costs = estimate(result, { turf: 25, edging: 10, mulch: 0, tree: 40 }, 10);
    expect(costs.subtotal).toBe(800 + plantingItems.length * 40);
    expect(costs.total).toBe(costs.subtotal + costs.subtotal / 10);
  });

  it("restores local changes and rejects invalid saved outlines", () => {
    expect(restore(JSON.stringify(example))).toEqual(example);
    expect(() => restore(JSON.stringify({ ...example, site: rectangle(0, 0, 2, 2) }))).toThrow("Invalid saved zone");
  });
});
