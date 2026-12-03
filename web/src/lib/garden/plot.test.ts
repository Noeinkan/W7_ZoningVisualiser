import { describe, expect, it } from "vitest";
import { contains, measure, overlaps, rectangle } from "./geometry";
import { validateZone } from "./model";
import { importPlots, readBuildings, readItalianParcels } from "./plot-data";
import { closedRing, designPlot, localGrid, plotAt } from "./plot";
import type { Coordinate, Plot } from "./plot";

const origin: Coordinate = [12.67, 41.8];
const grid = localGrid(origin);
const geoRectangle = (x: number, y: number, w: number, h: number) => rectangle(x, y, w, h).map(grid.unproject);
const ring = geoRectangle(0, 0, 24, 16);
const plot: Plot = { id: "Plot", ring, exclusions: [], source: "imported" };

describe("plot lookup and concept generation", () => {
  it("chooses the smallest containing plot and respects GeoJSON interior holes", () => {
    const alternate = { ...plot, id: "Smaller plot", ring: geoRectangle(1, 1, 10, 8), exclusions: [geoRectangle(2, 2, 2, 2)] };
    expect(plotAt(grid.unproject({ x: 3, y: 3 }), [plot, alternate])).toBe(plot);
    expect(plotAt(grid.unproject({ x: 5, y: 5 }), [plot, alternate])).toBe(alternate);
    expect(plotAt(grid.unproject({ x: -3, y: -3 }), [plot, alternate])).toBeUndefined();
  });

  it("retains the full plot and generates editable zones outside buildings", () => {
    const building = geoRectangle(0, 0, 10, 16);
    for (const style of ["economical", "modern", "natural"] as const) {
      const concept = designPlot(plot, [building], style);
      expect(concept).not.toBeNull();
      const { site, exclusions, zones } = concept;
      expect(contains(ring.map(grid.project), site)).toBe(true);
      expect(measure(site).area).toBeCloseTo(384);
      expect(exclusions).toHaveLength(1);
      expect(zones.reduce((area, zone) => area + measure(zone.outline).area, 0)).toBeCloseTo(224);
      for (const [index, zone] of zones.entries()) {
        expect(validateZone(zone.outline, site, zones.slice(0, index))).toBeUndefined();
        expect(overlaps(zone.outline, building.map(grid.project))).toBe(false);
      }
      expect(zones.some((zone) => zone.type === "patio")).toBe(style !== "economical");
    }
    expect(designPlot(plot, [ring], "modern").zones).toEqual([]);
  });

  it("keeps holes clear and fills a concave plot beyond the largest rectangle", () => {
    const concave = [{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 18 }, { x: 8, y: 18 },
      { x: 8, y: 10 }, { x: 0, y: 10 }].map(grid.unproject);
    const hole = geoRectangle(12, 6, 2, 2);
    const { site, exclusions, zones } = designPlot({ ...plot, ring: concave, exclusions: [hole] }, [], "natural");
    expect(zones.reduce((area, zone) => area + measure(zone.outline).area, 0)).toBeCloseTo(292);
    for (const [index, zone] of zones.entries()) {
      expect(validateZone(zone.outline, site, zones.slice(0, index))).toBeUndefined();
      expect(overlaps(zone.outline, exclusions[0])).toBe(false);
    }
  });

  it("imports parcel features and building features separately", () => {
    const results = importPlots({ type: "FeatureCollection", features: [
      { type: "Feature", geometry: { type: "Polygon", coordinates: [closedRing(ring)] } },
      { type: "Feature", properties: { building: "house" }, geometry: {
        type: "Polygon", coordinates: [closedRing(geoRectangle(1, 1, 6, 10))],
      } },
    ] });
    expect(results.plots).toHaveLength(1);
    expect(results.buildings).toHaveLength(1);
  });

  it("reads the coordinates and cadastral identifier returned by the Italian WFS", () => {
    const xml = '<wfs:FeatureCollection xmlns:wfs="http://www.opengis.net/wfs/2.0" xmlns:gml="http://www.opengis.net/gml/3.2" xmlns:CP="http://mapserver.gis.umn.edu/mapserver">' +
      '<CP:CadastralParcel><CP:msGeometry><gml:Polygon><gml:exterior><gml:LinearRing>' +
      '<gml:posList srsDimension="2">41.80459047 12.66673212 41.80459133 12.66673410 41.80478936 12.66647349 41.80459047 12.66673212</gml:posList>' +
      '</gml:LinearRing></gml:exterior></gml:Polygon></CP:msGeometry><CP:NATIONALCADASTRALREFERENCE>D773_002500.1307</CP:NATIONALCADASTRALREFERENCE>' +
      '</CP:CadastralParcel></wfs:FeatureCollection>';
    const entries = readItalianParcels(new DOMParser().parseFromString(xml, "application/xml"));
    expect(entries[0]).toMatchObject({ id: "D773_002500.1307", source: "italian-cadastre" });
    expect(entries[0].ring[0]).toEqual([12.66673212, 41.80459047]);
  });

  it("combines outer members of mapped building relations", () => {
    const points = closedRing(geoRectangle(1, 1, 6, 10)).map(([lon, lat]) => ({ lon, lat }));
    const relations = readBuildings({ elements: [
      { type: "relation", members: [
        { role: "outer", geometry: points.slice(0, 3) },
        { role: "outer", geometry: points.slice(2).reverse() },
      ] },
    ] });
    expect(relations).toEqual([geoRectangle(1, 1, 6, 10)]);
  });
});
