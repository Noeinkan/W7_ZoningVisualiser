import { MsoaRecord } from "@/types";
import type { FeatureCollection, Geometry } from "geojson";

function toNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function normaliseRecord(raw: Record<string, unknown>): MsoaRecord {
  return {
    msoa_code: String(raw.msoa_code ?? ""),
    msoa_name: String(raw.msoa_name ?? ""),
    median_price: toNumber(raw.median_price) ?? 0,
    pci_score: toNumber(raw.pci_score) ?? 0,
    regulatory_premium_low_pct: toNumber(raw.regulatory_premium_low_pct) ?? 0,
    regulatory_premium_high_pct: toNumber(raw.regulatory_premium_high_pct) ?? 0,
    green_belt_pct: toNumber(raw.green_belt_pct),
    conservation_area_pct: toNumber(raw.conservation_area_pct),
    listed_buildings_density:
      toNumber(raw.listed_buildings_density) ?? toNumber(raw.listed_building_density),
    article4_present: toNumber(raw.article4_present) ?? toNumber(raw.article_4_presence),
    flood_risk_pct: toNumber(raw.flood_risk_pct) ?? toNumber(raw.flood_risk_zone_pct),
    brownfield_pct: toNumber(raw.brownfield_pct) ?? toNumber(raw.brownfield_land_pct),
    lng: toNumber(raw.lng),
    lat: toNumber(raw.lat),
  };
}

export async function loadMsoaData(): Promise<MsoaRecord[]> {
  const res = await fetch("/data/msoa_pci_sample.json");
  if (!res.ok) throw new Error("Failed to load MSOA data");
  const data = (await res.json()) as Record<string, unknown>[];
  return data.map(normaliseRecord);
}

export async function loadMsoaFeatures(): Promise<FeatureCollection<Geometry, MsoaRecord> | null> {
  try {
    const res = await fetch("/data/msoa_enriched.geojson");
    if (!res.ok) return null;
    const fc = (await res.json()) as FeatureCollection<Geometry, Record<string, unknown>>;
    return {
      type: "FeatureCollection",
      features: fc.features.map((feature) => ({
        ...feature,
        properties: normaliseRecord(feature.properties ?? {}),
      })),
    };
  } catch {
    return null;
  }
}
