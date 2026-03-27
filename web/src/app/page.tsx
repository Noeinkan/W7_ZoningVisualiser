"use client";

import { useEffect, useMemo, useState } from "react";
import type { Feature, FeatureCollection, Polygon } from "geojson";
import { loadMsoaData } from "@/lib/data";
import { MsoaRecord, LayerVisibility } from "@/types";
import { Map } from "@/components/Map";
import { LayerControls } from "@/components/LayerControls";
import { InspectPanel } from "@/components/InspectPanel";
import { SearchBar } from "@/components/SearchBar";
import { Calculator } from "@/components/Calculator";
import { Legend } from "@/components/Legend";

const DEFAULT_VISIBILITY: LayerVisibility = {
  greenBelt: true,
  conservationArea: true,
  listedBuilding: true,
  floodRiskZone: true,
  article4Direction: true,
  brownfieldLand: false,
};

const MSOA_RADIUS = 0.02;

function msoaToFeature(row: MsoaRecord, idx: number): Feature<Polygon, MsoaRecord> {
  const lng = row.lng ?? -3 + (idx % 10) * 0.6;
  const lat = row.lat ?? 50.5 + Math.floor(idx / 10) * 0.5;
  const r = MSOA_RADIUS;
  return {
    type: "Feature",
    properties: row,
    geometry: {
      type: "Polygon",
      coordinates: [[
        [lng - r, lat - r],
        [lng + r, lat - r],
        [lng + r, lat + r],
        [lng - r, lat + r],
        [lng - r, lat - r],
      ]],
    },
  };
}

export default function HomePage() {
  const [rows, setRows] = useState<MsoaRecord[]>([]);
  const [selected, setSelected] = useState<MsoaRecord | undefined>();
  const [visibility, setVisibility] = useState<LayerVisibility>(DEFAULT_VISIBILITY);
  const [flyTo, setFlyTo] = useState<{ lng: number; lat: number } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadMsoaData()
      .then((data) => {
        setRows(data);
        setLoading(false);
      })
      .catch((err) => {
        console.error(err);
        setLoading(false);
      });
  }, []);

  const fc = useMemo<FeatureCollection<Polygon, MsoaRecord>>(
    () => ({
      type: "FeatureCollection",
      features: rows.map(msoaToFeature),
    }),
    [rows]
  );

  const comparables = useMemo(() => {
    if (!selected) return [];
    return rows
      .filter((r) => r.msoa_code !== selected.msoa_code && r.pci_score < selected.pci_score)
      .sort((a, b) => a.pci_score - b.pci_score);
  }, [rows, selected]);

  return (
    <main className="layout">
      <div className="map-container">
        <Map featureCollection={fc} onSelect={setSelected} flyTo={flyTo} />
        {loading && (
          <div className="loading-overlay">
            <span>Loading data&hellip;</span>
          </div>
        )}
      </div>
      <aside className="panel">
        <header className="panel-header">
          <h1>UK Planning Constraints<br /><span className="accent">x Housing Cost Visualiser</span></h1>
          <p className="label">
            MSOA-level median house prices overlaid with planning constraint intensity for England.
          </p>
        </header>
        <SearchBar onCoordinate={(lng, lat) => setFlyTo({ lng, lat })} />
        <LayerControls visibility={visibility} onChange={setVisibility} />
        <Legend />
        <InspectPanel selected={selected} />
        <Calculator selected={selected} comparables={comparables} />
        <footer className="panel-footer">
          <p className="label">
            Data: ONS, HM Land Registry, planning.data.gov.uk.
            Academic basis: Hilber &amp; Vermeulen (2016).
          </p>
        </footer>
      </aside>
    </main>
  );
}
