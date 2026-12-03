import { VectorTile } from "@mapbox/vector-tile";
import Pbf from "pbf";
import { readRing } from "./plot";
import type { GeoRing } from "./plot";

const tileIndex = "https://tiles.openfreemap.org/planet";
const zoom = 14;

function tileAddress(lng: number, lat: number) {
  const scale = 2 ** zoom;
  return {
    x: Math.floor((lng + 180) / 360 * scale),
    y: Math.floor((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) * scale / 2),
  };
}

async function downloadBuildings(template: string, x: number, y: number, bbox: number[]): Promise<GeoRing[]> {
  const url = template.replace("{z}", String(zoom)).replace("{x}", String(x)).replace("{y}", String(y));
  const response = await fetch(url, { signal: AbortSignal.timeout(8500), next: { revalidate: 86400 } });
  if (response.status === 204 || response.status === 404) return [];
  if (!response.ok) throw new Error("Building tiles unavailable");
  const tile = new VectorTile(new Pbf(new Uint8Array(await response.arrayBuffer())));
  const layer = tile.layers.building;
  if (!layer) return [];
  const [west, south, east, north] = bbox;
  const margin = .00015;
  const result: GeoRing[] = [];
  for (let i = 0; i < layer.length; i++) {
    const geometry = layer.feature(i).toGeoJSON(x, y, zoom).geometry;
    if (!geometry || (geometry.type !== "Polygon" && geometry.type !== "MultiPolygon")) continue;
    const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
    for (const [outer] of polygons) {
      const lng = outer.map((point) => point[0]);
      const lat = outer.map((point) => point[1]);
      if (Math.max(...lng) < west - margin || Math.min(...lng) > east + margin ||
        Math.max(...lat) < south - margin || Math.min(...lat) > north + margin) continue;
      const ring = readRing(outer);
      if (ring) result.push(ring);
    }
  }
  return result;
}

export async function buildingTiles(bbox: number[]) {
  const [west, south, east, north] = bbox;
  const map = await fetch(tileIndex, { signal: AbortSignal.timeout(8500), next: { revalidate: 86400 } });
  if (!map.ok) throw new Error("Building tile list unavailable");
  const { tiles } = await map.json();
  const template = tiles?.[0];
  if (typeof template !== "string" ||
    !/^https:\/\/tiles\.openfreemap\.org\/planet\/[a-zA-Z0-9_-]+\/\{z\}\/\{x\}\/\{y\}\.pbf$/.test(template)) {
    throw new Error("Unexpected tile address");
  }
  const topLeft = tileAddress(west, north);
  const bottomRight = tileAddress(east, south);
  const tasks: Promise<GeoRing[]>[] = [];
  for (let x = topLeft.x; x <= bottomRight.x; x++) {
    for (let y = topLeft.y; y <= bottomRight.y; y++) tasks.push(downloadBuildings(template, x, y, bbox));
  }
  return (await Promise.all(tasks)).flat();
}
