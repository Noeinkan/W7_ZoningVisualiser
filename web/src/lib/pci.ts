import { MsoaRecord, LayerVisibility } from "@/types";

export function getPremiumLabel(msoa: MsoaRecord): string {
  return `${msoa.regulatory_premium_low_pct}% - ${msoa.regulatory_premium_high_pct}%`;
}

export function getPciBand(pci: number): "Low" | "Medium" | "High" {
  if (pci < 33) return "Low";
  if (pci < 66) return "Medium";
  return "High";
}

type ContribEntry = {
  layerKey: keyof LayerVisibility;
  contribField: keyof MsoaRecord;
  label: string;
};

const CONTRIB_MAP: ContribEntry[] = [
  { layerKey: "greenBelt", contribField: "green_belt_pct_pci_contrib", label: "Green Belt" },
  { layerKey: "conservationArea", contribField: "conservation_area_pct_pci_contrib", label: "Conservation Areas" },
  { layerKey: "listedBuilding", contribField: "listed_building_density_pci_contrib", label: "Listed Buildings" },
  { layerKey: "article4Direction", contribField: "article_4_presence_pci_contrib", label: "Article 4 Directions" },
  { layerKey: "floodRiskZone", contribField: "flood_risk_zone_pct_pci_contrib", label: "Flood Risk Zones" },
  { layerKey: "brownfieldLand", contribField: "brownfield_land_pct_pci_contrib", label: "Brownfield Land" },
  { layerKey: "aonb", contribField: "aonb_pct_pci_contrib", label: "AONB / National Landscape" },
  { layerKey: "nationalPark", contribField: "national_park_pct_pci_contrib", label: "National Parks" },
  { layerKey: "sssi", contribField: "sssi_pct_pci_contrib", label: "SSSI" },
  { layerKey: "scheduledMonument", contribField: "scheduled_monument_density_pci_contrib", label: "Scheduled Monuments" },
  { layerKey: "treePreservationZone", contribField: "tree_preservation_zone_density_pci_contrib", label: "Tree Preservation" },
  { layerKey: "worldHeritageSite", contribField: "world_heritage_site_pct_pci_contrib", label: "World Heritage Sites" },
];

export type WhatIfResult = {
  originalPci: number;
  adjustedPci: number;
  originalPremiumLow: number;
  originalPremiumHigh: number;
  adjustedPremiumLow: number;
  adjustedPremiumHigh: number;
  originalPrice: number;
  counterfactualPriceLow: number;
  counterfactualPriceHigh: number;
  removedContributions: { label: string; value: number }[];
};

export function computeWhatIf(
  msoa: MsoaRecord,
  disabledLayers: Set<keyof LayerVisibility>
): WhatIfResult {
  const removedContributions: { label: string; value: number }[] = [];
  let removedPci = 0;

  for (const entry of CONTRIB_MAP) {
    const value = (msoa[entry.contribField] as number) ?? 0;
    if (disabledLayers.has(entry.layerKey) && value > 0) {
      removedPci += value;
      removedContributions.push({ label: entry.label, value });
    }
  }

  const adjustedPci = Math.max(0, msoa.pci_score - removedPci);
  const adjustedPremiumLow = +(adjustedPci * 0.15).toFixed(1);
  const adjustedPremiumHigh = +(adjustedPci * 0.35).toFixed(1);

  const basePrice = msoa.median_price / (1 + msoa.regulatory_premium_high_pct / 100);

  return {
    originalPci: msoa.pci_score,
    adjustedPci: +adjustedPci.toFixed(1),
    originalPremiumLow: msoa.regulatory_premium_low_pct,
    originalPremiumHigh: msoa.regulatory_premium_high_pct,
    adjustedPremiumLow,
    adjustedPremiumHigh,
    originalPrice: msoa.median_price,
    counterfactualPriceLow: Math.round(basePrice * (1 + adjustedPremiumLow / 100)),
    counterfactualPriceHigh: Math.round(basePrice * (1 + adjustedPremiumHigh / 100)),
    removedContributions,
  };
}
