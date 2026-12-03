import { measure, locate, validatePolygon } from "./geometry";
import type { Point, Polygon } from "./geometry";
import { clipObstacles, generateLayout, layoutSettings } from "./layout";
import type { ConceptStyle } from "./layout";
export type { ConceptStyle } from "./layout";

export type Country = "gb" | "it";
export type Coordinate = [longitude: number, latitude: number];
export type GeoRing = Coordinate[];
export type Plot = { id: string; ring: GeoRing; exclusions: GeoRing[]; source: "traced" | "imported" | "italian-cadastre" };
export type PlotOrigin = { id: string; source: Plot["source"]; country: Country };

export const countryViews = {
  gb: { longitude: -2.8, latitude: 54.1, zoom: 5.3, maxBounds: [[-11, 48.5], [3, 61.5]] },
  it: { longitude: 12.6, latitude: 42.7, zoom: 5.2, maxBounds: [[5.5, 34.5], [20, 48.5]] },
} satisfies Record<Country, { longitude: number; latitude: number; zoom: number; maxBounds: [Coordinate, Coordinate] }>;

export function inCountry([lng, lat]: Coordinate, country: Country) {
  const [[west, south], [east, north]] = countryViews[country].maxBounds;
  return lng >= west && lng <= east && lat >= south && lat <= north;
}

export function closedRing(ring: GeoRing): GeoRing {
  return ring.length ? [...ring, ring[0]] : [];
}

export function readRing(raw: unknown): GeoRing | null {
  if (!Array.isArray(raw) || raw.length < 4 || raw.length > 501) return null;
  if (!raw.every((pair) => Array.isArray(pair) && typeof pair[0] === "number" &&
    typeof pair[1] === "number" && Math.abs(pair[0]) <= 180 && Math.abs(pair[1]) <= 90)) return null;
  const ring: GeoRing = raw.map(([lng, lat]) => [lng, lat]);
  const first = ring[0];
  const last = ring.at(-1)!;
  if (first[0] !== last[0] || first[1] !== last[1]) return null;
  return ring.slice(0, -1);
}

export function localGrid([lng, lat]: Coordinate) {
  // Local tangent plane, evaluated at the plot latitude on the WGS84 ellipsoid.
  const radians = lat * Math.PI / 180;
  const eccentricitySquared = 0.00669437999014;
  const w = Math.sqrt(1 - eccentricitySquared * Math.sin(radians) ** 2);
  const perDegree = Math.PI * 6378137 / 180;
  const east = perDegree * Math.cos(radians) / w;
  const south = perDegree * (1 - eccentricitySquared) / w ** 3;
  return {
    project: ([longitude, latitude]: Coordinate): Point => ({ x: (longitude - lng) * east, y: (lat - latitude) * south }),
    unproject: ({ x, y }: Point): Coordinate => [lng + x / east, lat - y / south],
  };
}

export function plotBounds(ring: GeoRing): [Coordinate, Coordinate] {
  return [
    [Math.min(...ring.map(([lng]) => lng)), Math.min(...ring.map(([, lat]) => lat))],
    [Math.max(...ring.map(([lng]) => lng)), Math.max(...ring.map(([, lat]) => lat))],
  ];
}

export function validatePlot(ring: GeoRing) {
  if (ring.length < 3) return "Add at least three corners to the plot.";
  return validatePolygon(ring.map(localGrid(ring[0]).project));
}

export function plotAt(point: Coordinate, plots: Plot[]) {
  const grid = localGrid(point);
  const origin = { x: 0, y: 0 };
  return plots.filter(({ ring, exclusions }) => locate(origin, ring.map(grid.project)) !== "outside" &&
    exclusions.every((ring) => locate(origin, ring.map(grid.project)) === "outside"))
    .sort((a, b) => measure(a.ring.map(grid.project)).area - measure(b.ring.map(grid.project)).area)[0];
}

export function designPlot(plot: Plot, buildings: GeoRing[], style: ConceptStyle) {
  const grid = localGrid(plot.ring[0]);
  const site = plot.ring.map(grid.project);
  const exclusions = clipObstacles(site, [...plot.exclusions, ...buildings].map((ring) => ring.map(grid.project)));
  const zones = generateLayout(site, exclusions, layoutSettings(style));
  return {
    site, exclusions, zones,
    previewZones: zones.map((zone) => ({ type: zone.type, ring: zone.outline.map(grid.unproject) })),
  };
}
