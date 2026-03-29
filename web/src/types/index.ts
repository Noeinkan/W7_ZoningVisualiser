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
  aonb_pct?: number;
  national_park_pct?: number;
  sssi_pct?: number;
  scheduled_monuments_density?: number;
  tpo_density?: number;
  world_heritage_site_pct?: number;
  // Per-constraint PCI contributions (for what-if calculator)
  green_belt_pct_pci_contrib?: number;
  conservation_area_pct_pci_contrib?: number;
  listed_building_density_pci_contrib?: number;
  article_4_presence_pci_contrib?: number;
  flood_risk_zone_pct_pci_contrib?: number;
  brownfield_land_pct_pci_contrib?: number;
  aonb_pct_pci_contrib?: number;
  national_park_pct_pci_contrib?: number;
  sssi_pct_pci_contrib?: number;
  scheduled_monument_density_pci_contrib?: number;
  tree_preservation_zone_density_pci_contrib?: number;
  world_heritage_site_pct_pci_contrib?: number;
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
  aonb: boolean;
  nationalPark: boolean;
  sssi: boolean;
  scheduledMonument: boolean;
  treePreservationZone: boolean;
  worldHeritageSite: boolean;
};

export const LAYER_META: Record<keyof LayerVisibility, { label: string; colour: string }> = {
  greenBelt: { label: "Green Belt", colour: "#22c55e" },
  conservationArea: { label: "Conservation Areas", colour: "#f59e0b" },
  listedBuilding: { label: "Listed Buildings", colour: "#a855f7" },
  floodRiskZone: { label: "Flood Risk Zones", colour: "#38bdf8" },
  article4Direction: { label: "Article 4 Directions", colour: "#f43f5e" },
  brownfieldLand: { label: "Brownfield Land", colour: "#78716c" },
  aonb: { label: "AONB / National Landscape", colour: "#059669" },
  nationalPark: { label: "National Parks", colour: "#15803d" },
  sssi: { label: "SSSI", colour: "#7c3aed" },
  scheduledMonument: { label: "Scheduled Monuments", colour: "#db2777" },
  treePreservationZone: { label: "Tree Preservation", colour: "#65a30d" },
  worldHeritageSite: { label: "World Heritage Sites", colour: "#0891b2" },
};

export type ConstraintContribKey = keyof {
  [K in keyof MsoaRecord as K extends `${string}_pci_contrib` ? K : never]: MsoaRecord[K];
};
