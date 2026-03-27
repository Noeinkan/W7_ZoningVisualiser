import { MsoaRecord } from "@/types";

export async function loadMsoaData(): Promise<MsoaRecord[]> {
  const res = await fetch("/data/msoa_pci_sample.json");
  if (!res.ok) {
    throw new Error("Failed to load MSOA data");
  }
  return (await res.json()) as MsoaRecord[];
}
