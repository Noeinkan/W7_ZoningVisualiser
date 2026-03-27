export type MsoaRecord = {
  msoa_code: string;
  msoa_name: string;
  median_price: number;
  pci_score: number;
  regulatory_premium_low_pct: number;
  regulatory_premium_high_pct: number;
  green_belt_pct?: number;
  conservation_area_pct?: number;
  listed_buildings_density?: number;
  article4_present?: number;
  flood_risk_pct?: number;
  brownfield_pct?: number;
  lng?: number;
  lat?: number;
};

export type LayerVisibility = {
  greenBelt: boolean;
  conservationArea: boolean;
  listedBuilding: boolean;
  floodRiskZone: boolean;
  article4Direction: boolean;
  brownfieldLand: boolean;
};

export const LAYER_META: Record<keyof LayerVisibility, { label: string; colour: string }> = {
  greenBelt: { label: "Green Belt", colour: "#22c55e" },
  conservationArea: { label: "Conservation Areas", colour: "#f59e0b" },
  listedBuilding: { label: "Listed Buildings", colour: "#a855f7" },
  floodRiskZone: { label: "Flood Risk Zones", colour: "#38bdf8" },
  article4Direction: { label: "Article 4 Directions", colour: "#f43f5e" },
  brownfieldLand: { label: "Brownfield Land", colour: "#78716c" },
};

