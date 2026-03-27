"use client";

import { useEffect, useMemo, useState } from "react";
import type { Feature, FeatureCollection, Geometry, Polygon } from "geojson";
import { loadMsoaData, loadMsoaFeatures } from "@/lib/data";
import { MsoaRecord, LayerVisibility } from "@/types";
import { Map } from "@/components/Map";
import { LayerControls } from "@/components/LayerControls";
import { InspectPanel } from "@/components/InspectPanel";
import { SearchBar } from "@/components/SearchBar";
import { Calculator } from "@/components/Calculator";
import { Legend } from "@/components/Legend";
import { ErrorBoundary } from "@/components/ErrorBoundary";

const DEFAULT_VISIBILITY: LayerVisibility = {
  greenBelt: true,
  conservationArea: true,
  listedBuilding: true,
  floodRiskZone: true,
  article4Direction: true,
  brownfieldLand: false,
};

const MSOA_RADIUS = 0.02;
type ColourMode = "price" | "pci";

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
  const [features, setFeatures] = useState<FeatureCollection<Geometry, MsoaRecord> | null>(null);
  const [colourMode, setColourMode] = useState<ColourMode>("price");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([loadMsoaData(), loadMsoaFeatures()])
      .then(([data, boundaryFeatures]) => {
        setRows(data);
        setFeatures(boundaryFeatures);
        setLoading(false);
      })
      .catch((err) => {
        console.error(err);
        setLoading(false);
      });
  }, []);

  const fc = useMemo<FeatureCollection<Geometry, MsoaRecord>>(() => {
    if (features) return features;
    return {
      type: "FeatureCollection",
      features: rows.map(msoaToFeature),
    };
  }, [features, rows]);

  const comparables = useMemo(() => {
    if (!selected) return [];
    return rows
      .filter((r) => r.msoa_code !== selected.msoa_code && r.pci_score < selected.pci_score)
      .sort((a, b) => a.pci_score - b.pci_score);
  }, [rows, selected]);

  const handleCoordinate = (lng: number, lat: number, msoa?: string) => {
    setFlyTo({ lng, lat });
    if (!msoa) return;
    const query = msoa.trim().toLowerCase();
    const matched = rows.find((r) => r.msoa_name.trim().toLowerCase() === query);
    if (matched) setSelected(matched);
  };

  return (
    <main className="layout">
      <div className="map-container">
        <ErrorBoundary fallbackMessage="The map failed to load. Please refresh.">
          <Map
            featureCollection={fc}
            onSelect={setSelected}
            flyTo={flyTo}
            visibility={visibility}
            colourMode={colourMode}
          />
        </ErrorBoundary>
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
        <SearchBar onCoordinate={handleCoordinate} />
        <ErrorBoundary fallbackMessage="The side panel failed to render.">
          <LayerControls
            visibility={visibility}
            onChange={setVisibility}
            colourMode={colourMode}
            onColourModeChange={setColourMode}
          />
          <Legend colourMode={colourMode} />
          <InspectPanel selected={selected} />
          <Calculator selected={selected} comparables={comparables} />
        </ErrorBoundary>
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
