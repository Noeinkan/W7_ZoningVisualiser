import { readRing } from "./plot";
import type { Coordinate, GeoRing, Plot } from "./plot";

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function importPlots(data: unknown): { plots: Plot[]; buildings: GeoRing[] } {
  const features = object(data) && data.type === "FeatureCollection" && Array.isArray(data.features)
    ? data.features : [data];
  if (features.length > 3000) throw new Error("Import a local GeoJSON extract with up to 3,000 features.");
  const plots: Plot[] = [];
  const buildings: GeoRing[] = [];
  for (const [index, feature] of features.entries()) {
    if (!object(feature)) continue;
    const geometry = feature.type === "Feature" ? feature.geometry : feature;
    if (!object(geometry) || !Array.isArray(geometry.coordinates)) continue;
    const groups = geometry.type === "Polygon" ? [geometry.coordinates] :
      geometry.type === "MultiPolygon" ? geometry.coordinates : [];
    const properties = feature.properties;
    const building = object(properties) && ((properties.building && properties.building !== "no") ||
      properties.kind === "building");
    for (const [part, group] of groups.entries()) {
      if (!Array.isArray(group) || !group.length) continue;
      const [ring, ...exclusions] = group.map(readRing);
      if (!ring || exclusions.some((hole) => !hole)) continue;
      if (building) buildings.push(ring);
      else plots.push({ id: `Imported plot ${index + 1}${part ? `.${part + 1}` : ""}`,
        ring, exclusions: exclusions as GeoRing[], source: "imported" });
    }
  }
  return { plots, buildings };
}

export function readItalianParcels(document: Document): Plot[] {
  if (document.getElementsByTagNameNS("*", "Exception").length || document.querySelector("parsererror")) {
    throw new Error("The Italian cadastral service could not return boundaries.");
  }
  return [...document.getElementsByTagNameNS("*", "CadastralParcel")].flatMap((parcel, index) => {
    const reference = (parcel.getElementsByTagNameNS("*", "NATIONALCADASTRALREFERENCE")[0] ??
      parcel.getElementsByTagNameNS("*", "nationalCadastralReference")[0])?.textContent?.trim();
    return [...parcel.getElementsByTagNameNS("*", "Polygon")].flatMap((polygon, part) => {
      const outer = polygon.getElementsByTagNameNS("*", "exterior")[0];
      const rings = outer ? [outer, ...polygon.getElementsByTagNameNS("*", "interior")] : [];
      const [ring, ...exclusions] = rings.map((element) => {
        const node = element.getElementsByTagNameNS("*", "posList")[0];
        const raw = node?.textContent?.trim();
        if (!raw || (node.getAttribute("srsDimension") ?? "2") !== "2") return null;
        const values = raw.split(/\s+/).map(Number);
        const points: Coordinate[] = [];
        for (let i = 0; i < values.length; i += 2) points.push([values[i + 1], values[i]]);
        return readRing(points);
      });
      return ring && exclusions.every(Boolean) ? [{
        id: (reference || `Cadastral parcel ${index + 1}`) + (part ? `.${part + 1}` : ""),
        ring, exclusions: exclusions as GeoRing[], source: "italian-cadastre" as const,
      }] : [];
    });
  });
}

export function readBuildings(data: unknown): GeoRing[] {
  if (!object(data) || !Array.isArray(data.elements) || data.remark) throw new Error("Building service response was incomplete.");
  const areas: GeoRing[] = [];
  const coordinates = (raw: unknown): GeoRing => Array.isArray(raw) ? raw.flatMap((point): Coordinate[] =>
    object(point) && typeof point.lon === "number" && typeof point.lat === "number" ? [[point.lon, point.lat]] : []) : [];
  const same = (a: Coordinate, b: Coordinate) => a[0] === b[0] && a[1] === b[1];

  for (const element of data.elements) {
    if (!object(element)) continue;
    const parts = element.type === "relation" && Array.isArray(element.members)
      ? element.members.filter((member) => object(member) && member.role === "outer").map((member) => coordinates(member.geometry))
      : [coordinates(element.geometry)];
    const pending = parts.filter((part) => part.length >= 2);
    while (pending.length) {
      const joined = [...pending.shift()!];
      while (!same(joined[0], joined.at(-1)!)) {
        const end = joined.at(-1)!;
        const next = pending.findIndex((part) => same(end, part[0]) || same(end, part.at(-1)!));
        if (next < 0) break;
        const [section] = pending.splice(next, 1);
        joined.push(...(same(end, section[0]) ? section : [...section].reverse()).slice(1));
      }
      const ring = readRing(joined);
      if (ring) areas.push(ring);
      else if (joined.length >= 3) {
        // Use an enclosing footprint for incomplete building geometry.
        const x = joined.map(([lng]) => lng);
        const y = joined.map(([, lat]) => lat);
        const [west, south, east, north] = [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)];
        if (east > west && north > south) areas.push([[west, south], [east, south], [east, north], [west, north]]);
      }
    }
  }
  return areas;
}
