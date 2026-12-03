import { overlaps, validatePolygon } from "./geometry";
import type { Polygon } from "./geometry";
import { exampleBoundary, exampleZones, validateZone, zoneTypes } from "./model";
import type { Zone } from "./model";
import { rateBook } from "./costs";
import type { Rates } from "./costs";
import type { PlotOrigin } from "./plot";
import { presets } from "./layout";
import type { ConceptStyle, LayoutSettings } from "./layout";

export type Project = { site: Polygon | null; zones: Zone[]; rates: Rates; allowance: number; origin?: PlotOrigin; exclusions?: Polygon[]; layout?: LayoutSettings };
export const example: Project = { site: exampleBoundary, zones: exampleZones, rates: {}, allowance: 10 };
export const blank: Project = { site: null, zones: [], rates: {}, allowance: 10 };
export const storageKey = "w9-garden-project-v1";

const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const inRange = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;

function isPolygon(value: unknown): value is Polygon {
  return Array.isArray(value) && value.every((point) => object(point) &&
    inRange(point.x, -10000, 10000) && inRange(point.y, -10000, 10000)) && !validatePolygon(value);
}

export function restore(raw: string): Project {
  const data: unknown = JSON.parse(raw);
  if (!object(data) || !(data.site === null || isPolygon(data.site)) || !Array.isArray(data.zones) ||
    data.zones.length > 60 || !object(data.rates) || !inRange(data.allowance, 0, 100)) {
    throw new Error("Invalid saved project");
  }

  const rates = Object.fromEntries(Object.entries(data.rates).filter(([key, value]) =>
    Object.hasOwn(rateBook, key) && inRange(value, 0, 100000)));

  const exclusions = Array.isArray(data.exclusions) && data.exclusions.every(isPolygon) ? data.exclusions : [];
  const zones: Zone[] = [];
  for (const zone of data.zones) {
    if (!object(zone) || typeof zone.id !== "string" || zones.some(({ id }) => id === zone.id) ||
      typeof zone.name !== "string" || zone.name.length > 36 || typeof zone.type !== "string" ||
      !Object.hasOwn(zoneTypes, zone.type) || !isPolygon(zone.outline) ||
      !data.site || validateZone(zone.outline, data.site, zones) ||
      !inRange(zone.density, 0, 100) || !inRange(zone.spacing, 1, 40) ||
      !inRange(zone.treeShare, 0, 100) || !inRange(zone.seed, 0, Number.MAX_SAFE_INTEGER) ||
      (zone.pattern !== "ordered" && zone.pattern !== "natural") || typeof zone.edging !== "boolean") {
      throw new Error("Invalid saved zone");
    }
    if (zone.type !== "retained" && exclusions.some((outline) => overlaps(outline, zone.outline as Polygon))) {
      throw new Error("A saved zone overlaps an exclusion");
    }
    const choices: readonly unknown[] = zoneTypes[zone.type as keyof typeof zoneTypes].materials;
    if (choices.length ? !choices.includes(zone.material) : zone.material !== null || zone.edging) {
      throw new Error("Invalid saved material");
    }
    zones.push(zone as Zone);
  }
  const origin = data.origin;
  const result: Project = { site: data.site, zones, rates, allowance: data.allowance };
  if (exclusions.length) result.exclusions = exclusions;
  const layout = data.layout;
  if (object(layout) && typeof layout.style === "string" && Object.hasOwn(presets, layout.style) &&
    inRange(layout.planting, 0, 100) && inRange(layout.pathWidth, 0.6, 2.6) &&
    typeof layout.variant === "number" && Number.isSafeInteger(layout.variant) && layout.variant >= 0) {
    result.layout = { style: layout.style as ConceptStyle, planting: layout.planting,
      pathWidth: layout.pathWidth, variant: layout.variant };
  }
  if (object(origin) && typeof origin.id === "string" && origin.id.length <= 120 &&
    (origin.country === "it" || origin.country === "gb") &&
    (origin.source === "traced" || origin.source === "imported" || origin.source === "italian-cadastre")) {
    result.origin = { id: origin.id, country: origin.country, source: origin.source };
  }
  return result;
}
