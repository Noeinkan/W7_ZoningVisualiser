import { unstable_cache } from "next/cache";
import { NextResponse } from "next/server";
import { buildingTiles } from "@/lib/garden/building-tiles";
import { inCountry } from "@/lib/garden/plot";
import { readBuildings } from "@/lib/garden/plot-data";
import type { Coordinate, Country } from "@/lib/garden/plot";

const cadastre = "https://wfs.cartografia.agenziaentrate.gov.it/inspire/wfs/owfs01.php";
const overpass = process.env.GARDEN_OVERPASS_URL;

function numbers(value: string | null, count: number) {
  const parts = value?.split(",") ?? [];
  if (parts.length !== count || parts.some((part) => !part.trim() || !Number.isFinite(Number(part)))) return;
  return parts.map(Number);
}

const mappedBuildings = unstable_cache(async (endpoint: string, bbox: string) => {
  const query = `[out:json][timeout:8];(way["building"](${bbox});relation["building"]["type"="multipolygon"](${bbox}););out geom;`;
  const url = new URL(endpoint);
  url.searchParams.set("data", query);
  const response = await fetch(url, { signal: AbortSignal.timeout(8500), cache: "no-store",
    headers: { Accept: "application/json", "User-Agent": "W9-GardenDesign/0.1" } });
  if (!response.ok) throw new Error("Footprints unavailable");
  return readBuildings(await response.json());
}, ["garden-overpass-v2"], { revalidate: 86400 });

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const country = params.get("country");
  if (country !== "gb" && country !== "it") return NextResponse.json({ error: "Choose the UK or Italy." }, { status: 400 });
  const valid = (point: Coordinate, testCountry: Country = country) => inCountry(point, testCountry);
  try {
    if (params.get("kind") === "parcel" && country === "it") {
      const point = numbers(params.get("point"), 2) as Coordinate | undefined;
      if (!point || !valid(point)) return NextResponse.json({ error: "Choose a point in Italy." }, { status: 400 });
      const [lng, lat] = point;
      const delta = 0.00001;
      const url = new URL(cadastre);
      url.search = new URLSearchParams({
        language: "ita", SERVICE: "WFS", VERSION: "2.0.0", TYPENAMES: "CP:CadastralParcel",
        SRSNAME: "urn:ogc:def:crs:EPSG::6706", REQUEST: "GetFeature", COUNT: "20",
        BBOX: [lat - delta, lng - delta, lat + delta, lng + delta].map((value) => value.toFixed(6)).join(","),
      }).toString();
      const response = await fetch(url, { signal: AbortSignal.timeout(12000), next: { revalidate: 86400 } });
      if (!response.ok) throw new Error("Cadastre unavailable");
      const xml = await response.text();
      if (xml.length > 2_000_000) throw new Error("Unexpected cadastral response");
      return NextResponse.json({ xml });
    }

    if (params.get("kind") === "buildings") {
      const box = numbers(params.get("box"), 4);
      if (!box) return NextResponse.json({ error: "Choose a valid plot first." }, { status: 400 });
      const [west, south, east, north] = box;
      if (!valid([west, south]) || !valid([east, north]) || east <= west || north <= south ||
        east - west > 0.006 || north - south > 0.004) {
        return NextResponse.json({ error: "Building lookup supports one garden-size plot." }, { status: 400 });
      }
      if (overpass) {
        const margin = 0.00015;
        const bbox = [south - margin, west - margin, north + margin, east + margin].map((value) => value.toFixed(6)).join(",");
        try {
          return NextResponse.json({ rings: await mappedBuildings(overpass, bbox), source: "overpass" });
        } catch {
          // Use open vector tiles when the configured footprint service cannot respond.
        }
      }
      return NextResponse.json({ rings: await buildingTiles(box), source: "openfreemap" });
    }

    return NextResponse.json({ error: "Unsupported lookup." }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "The public map service is unavailable. You can trace the outline or import GeoJSON." }, { status: 502 });
  }
}
