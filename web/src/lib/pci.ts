import { MsoaRecord } from "@/types";

export function getPremiumLabel(msoa: MsoaRecord): string {
  return `${msoa.regulatory_premium_low_pct}% - ${msoa.regulatory_premium_high_pct}%`;
}

export function getPciBand(pci: number): "Low" | "Medium" | "High" {
  if (pci < 33) return "Low";
  if (pci < 66) return "Medium";
  return "High";
}
