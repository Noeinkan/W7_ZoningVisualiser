"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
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
  aonb: true,
  nationalPark: true,
  sssi: false,
  scheduledMonument: false,
  treePreservationZone: false,
  worldHeritageSite: false,
};

const MSOA_RADIUS = 0.006;
const HEX_SIDES = 6;
type ColourMode = "price" | "pci";

const PMTILES_URL = process.env.NEXT_PUBLIC_PMTILES_URL || "";

function parseHash(): { msoa?: string; mode?: ColourMode } {
  if (typeof window === "undefined") return {};
  const params = new URLSearchParams(window.location.hash.slice(1));
  return {
    msoa: params.get("msoa") ?? undefined,
    mode: (params.get("mode") as ColourMode) ?? undefined,
  };
}

function updateHash(msoa?: string, mode?: ColourMode) {
  if (typeof window === "undefined") return;
  const params = new URLSearchParams();
  if (msoa) params.set("msoa", msoa);
  if (mode) params.set("mode", mode);
  const hash = params.toString();
  window.history.replaceState(null, "", hash ? `#${hash}` : window.location.pathname);
}

function msoaToFeature(row: MsoaRecord, idx: number): Feature<Polygon, MsoaRecord> {
  const lng = row.lng ?? -3 + (idx % 10) * 0.6;
  const lat = row.lat ?? 50.5 + Math.floor(idx / 10) * 0.5;
  const r = MSOA_RADIUS;
  const lngScale = 1 / Math.cos((lat * Math.PI) / 180);
  const coords: [number, number][] = [];
  for (let i = 0; i <= HEX_SIDES; i++) {
    const angle = (Math.PI * 2 * (i % HEX_SIDES)) / HEX_SIDES - Math.PI / 6;
    coords.push([lng + r * lngScale * Math.cos(angle), lat + r * Math.sin(angle)]);
  }
  return {
    type: "Feature",
    properties: row,
    geometry: { type: "Polygon", coordinates: [coords] },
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
    const { mode } = parseHash();
    if (mode === "price" || mode === "pci") setColourMode(mode);
  }, []);

  useEffect(() => {
    Promise.all([loadMsoaData(), loadMsoaFeatures()])
      .then(([data, boundaryFeatures]) => {
        setRows(data);
        setFeatures(boundaryFeatures);
        setLoading(false);

        const { msoa } = parseHash();
        if (msoa) {
          const match = data.find((r) => r.msoa_code === msoa);
          if (match) {
            setSelected(match);
            if (match.lng && match.lat) setFlyTo({ lng: match.lng, lat: match.lat });
          }
        }
      })
      .catch((err) => {
        console.error(err);
        setLoading(false);
      });
  }, []);

  const handleSelect = useCallback((record: MsoaRecord | undefined) => {
    setSelected(record);
    updateHash(record?.msoa_code, colourMode);
  }, [colourMode]);

  const handleColourModeChange = useCallback((mode: ColourMode) => {
    setColourMode(mode);
    updateHash(selected?.msoa_code, mode);
  }, [selected]);

  const fc = useMemo<FeatureCollection<Geometry, MsoaRecord> | null>(() => {
    if (PMTILES_URL) return null;
    if (features) return features;
    if (rows.length === 0) return null;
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
    if (matched) {
      setSelected(matched);
      updateHash(matched.msoa_code, colourMode);
    }
  };

  return (
    <main className="layout">
      <div className="map-container">
        <ErrorBoundary fallbackMessage="The map failed to load. Please refresh.">
          <Map
            featureCollection={fc}
            pmtilesUrl={PMTILES_URL || undefined}
            onSelect={handleSelect}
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
            onColourModeChange={handleColourModeChange}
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
