import polygonClipping from "polygon-clipping";
import type { Polygon as ClipPolygon, MultiPolygon, Pair, Ring } from "polygon-clipping";
import { bounds, measure, rectangle, validatePolygon } from "./geometry";
import type { Point, Polygon } from "./geometry";
import { createZone } from "./model";
import type { ZoneType } from "./model";

export type ConceptStyle = "economical" | "modern" | "natural";
export type LayoutSettings = { style: ConceptStyle; planting: number; pathWidth: number; variant: number };

export const presets = {
  economical: { label: "Low maintenance", planting: 35, pathWidth: 1 },
  modern: { label: "Entertaining", planting: 55, pathWidth: 1.4 },
  natural: { label: "Wildlife garden", planting: 85, pathWidth: 1.2 },
} satisfies Record<ConceptStyle, { label: string; planting: number; pathWidth: number }>;

export function layoutSettings(style: ConceptStyle): LayoutSettings {
  const { planting, pathWidth } = presets[style];
  return { style, planting, pathWidth, variant: 0 };
}

function clipPolygon(outline: Polygon): ClipPolygon {
  const ring = outline.map(({ x, y }): Pair => [x, y]);
  return [[...ring, ring[0]]];
}

// The editor stores simple polygons. Split a piece across a hole so its area
// is measured exactly and the hole remains clear in both views.
function simpleOutlines(pieces: MultiPolygon): Polygon[] {
  const outlines: Polygon[] = [];
  const pending = [...pieces];
  function asOutline(ring: Ring): Point[] {
    return ring.slice(0, -1).map(([x, y]) => ({ x, y }));
  }
  while (pending.length && outlines.length <= 60) {
    const [outer, hole, ...otherHoles] = pending.pop()!;
    const outline = asOutline(outer);
    if (!hole) {
      if (!validatePolygon(outline) && measure(outline).area >= 0.05) outlines.push(outline);
      continue;
    }
    const box = bounds(outline);
    const gap = bounds(asOutline(hole));
    const split = gap.minX + gap.width / 2 - box.minX;
    const piece = [outer, hole, ...otherHoles];
    const halves = [
      rectangle(box.minX, box.minY, split, box.depth),
      rectangle(box.minX + split, box.minY, box.width - split, box.depth),
    ];
    const next = halves.flatMap((half) => polygonClipping.intersection(piece, clipPolygon(half)));
    if (next.every((part) => part.length < piece.length)) pending.push(...next);
    else return [];
  }
  return outlines;
}

export function clipObstacles(site: Polygon, obstacles: readonly Polygon[]) {
  const boundary = clipPolygon(site);
  return obstacles.filter((outline) => outline.length >= 3)
    .flatMap((outline) => simpleOutlines(polygonClipping.intersection(boundary, clipPolygon(outline))));
}

export function generateLayout(site: Polygon, excluded: readonly Polygon[], settings: LayoutSettings) {
  const { style, variant, planting } = settings;
  const { minX, minY, width, depth } = bounds(site);
  if (Math.min(width, depth) < 1 || measure(site).area < 3) return [];
  const transpose = variant % 2 === 1;
  const reverse = variant % 4 >= 2;
  const span = transpose ? depth : width;
  const run = transpose ? width : depth;
  const path = span < 3 ? 0 : Math.min(settings.pathWidth, span * 0.25);
  const border = Math.min(4.5, span * (0.055 + planting / 760));
  const terrace = style === "economical" || run < 4 ? 0 : Math.min(4.5, run * (style === "modern" ? 0.32 : 0.18));
  const rearBed = Math.min(3.2, (run - terrace) * (style === "natural" ? 0.2 : 0.12));
  const pathStart = style === "modern" ? span * 0.38 : span - border - path;
  const available = polygonClipping.difference(clipPolygon(site), ...excluded.filter((ring) => ring.length >= 3).map(clipPolygon));
  const bands: { type: ZoneType; x: number; y: number; w: number; h: number }[] = [
    { type: "path", x: pathStart, y: 0, w: path, h: run },
    { type: "planting", x: 0, y: 0, w: border, h: run },
    { type: "planting", x: span - border, y: 0, w: border, h: run },
  ];
  for (const [start, end] of [[border, pathStart], [pathStart + path, span - border]]) {
    if (end - start < 0.01) continue;
    bands.push(
      { type: "patio", x: start, y: 0, w: end - start, h: terrace },
      { type: "lawn", x: start, y: terrace, w: end - start, h: run - terrace - rearBed },
      { type: "planting", x: start, y: run - rearBed, w: end - start, h: rearBed },
    );
  }
  const zones = bands.flatMap(({ type, x, y, w, h }, index) => {
    if (w <= 0 || h <= 0) return [];
    const patch = rectangle(x, y, w, h).map((point) => {
      const across = reverse ? span - point.x : point.x;
      return { x: minX + (transpose ? point.y : across), y: minY + (transpose ? across : point.y) };
    });
    return simpleOutlines(polygonClipping.intersection(available, clipPolygon(patch))).map((outline, part) => {
      const zone = createZone("generated-" + index + "-" + part, type, outline);
      zone.seed = variant + 1;
      if (type === "planting") {
        zone.density = planting;
        zone.spacing = style === "natural" ? 1.45 : 1.9;
        zone.treeShare = style === "natural" ? 25 : 15;
        zone.pattern = style === "modern" ? "ordered" : "natural";
      }
      if (type === "path" && style === "modern") zone.material = "slabs";
      if (type === "lawn" && style === "natural") zone.material = "meadow";
      if (type === "patio") zone.density = 40;
      return zone;
    });
  });
  return zones.length <= 60 ? zones : [];
}
