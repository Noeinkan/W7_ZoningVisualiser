import { contains, overlaps, rectangle, validatePolygon } from "./geometry";
import type { Polygon } from "./geometry";

export const materials = {
  turf: { label: "Rolled turf", rate: 18 },
  meadow: { label: "Meadow seed", rate: 8 },
  mulch: { label: "Bark mulch", rate: 12 },
  compost: { label: "Compost dressing", rate: 15 },
  slabs: { label: "Concrete paving", rate: 75 },
  stone: { label: "Natural stone", rate: 110 },
  gravel: { label: "Self-binding gravel", rate: 32 },
  play: { label: "Play bark", rate: 36 },
} as const;

export type Material = keyof typeof materials;

export const zoneTypes = {
  lawn: { label: "Lawn", colour: "#b6cb8b", ink: "#425a34", materials: ["turf", "meadow"] },
  planting: { label: "Planting", colour: "#92b39d", ink: "#234f3b", materials: ["mulch", "compost"] },
  patio: { label: "Patio", colour: "#dcc0a5", ink: "#684a37", materials: ["slabs", "stone"] },
  path: { label: "Pathway", colour: "#e5d5ad", ink: "#655630", materials: ["gravel", "slabs", "stone"] },
  recreation: { label: "Recreation", colour: "#d0c0d8", ink: "#614a6a", materials: ["play", "turf"] },
  retained: { label: "Retained area", colour: "#cbd0c8", ink: "#4c564d", materials: [] },
} as const satisfies Record<string, { label: string; colour: string; ink: string; materials: readonly Material[] }>;

export type ZoneType = keyof typeof zoneTypes;
export const extras = {
  tree: { label: "Trees", unit: "nr", rate: 185 },
  shrub: { label: "Shrubs", unit: "nr", rate: 19 },
  bench: { label: "Benches", unit: "nr", rate: 320 },
  edging: { label: "Edging", unit: "m", rate: 16 },
} as const;
export type RateKey = Material | keyof typeof extras;
export type Pattern = "ordered" | "natural";

export type Zone = {
  id: string;
  name: string;
  type: ZoneType;
  outline: Polygon;
  material: Material | null;
  density: number;
  spacing: number;
  treeShare: number;
  pattern: Pattern;
  seed: number;
  edging: boolean;
};

export function createZone(id: string, type: ZoneType, outline: Polygon): Zone {
  const choices: readonly Material[] = zoneTypes[type].materials;
  return {
    id, type, outline, name: zoneTypes[type].label, material: choices[0] ?? null,
    density: type === "planting" ? 75 : type === "recreation" ? 20 : 0,
    spacing: type === "planting" ? 2.5 : 3, treeShare: 30, pattern: "natural", seed: 1, edging: false,
  };
}

export function validateZone(outline: Polygon, site: Polygon, others: readonly Zone[]) {
  const invalid = validatePolygon(outline);
  if (invalid) return invalid;
  if (!contains(site, outline)) return "Keep the entire zone inside the site boundary.";
  const conflict = others.find((zone) => overlaps(outline, zone.outline));
  if (conflict) return `This zone overlaps ${conflict.name}. Shared edges are allowed.`;
}

export const exampleBoundary = rectangle(0, 0, 36, 24);
export const exampleZones: Zone[] = [
  { ...createZone("planting-a", "planting", rectangle(0, 0, 36, 5)), name: "North planting" },
  { ...createZone("lawn", "lawn", rectangle(0, 5, 23, 13)), name: "Central lawn" },
  { ...createZone("path-a", "path", rectangle(23, 5, 3, 19)), name: "Garden walk", edging: true },
  { ...createZone("patio", "patio", rectangle(26, 5, 10, 8)), name: "Dining terrace" },
  { ...createZone("recreation", "recreation", rectangle(26, 13, 10, 11)), name: "Play area" },
  { ...createZone("planting-b", "planting", rectangle(0, 18, 23, 6)), name: "South planting" },
];

export const canGenerate = (type: ZoneType) => type === "planting" || type === "patio" || type === "recreation";
