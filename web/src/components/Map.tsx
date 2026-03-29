"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import MapGL, { Layer, MapRef, Source } from "react-map-gl/maplibre";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { Protocol } from "pmtiles";
import type { FeatureCollection, Geometry } from "geojson";
import type {
  ExpressionSpecification,
  FillLayerSpecification,
  LineLayerSpecification,
  MapGeoJSONFeature,
  MapLayerMouseEvent,
} from "maplibre-gl";
import { LayerVisibility, MsoaRecord } from "@/types";
import { choroplethStops, pciStops } from "@/lib/colours";

type FillLayerDef = Omit<FillLayerSpecification, "source">;
type LineLayerDef = Omit<LineLayerSpecification, "source">;

type Props = {
  featureCollection: FeatureCollection<Geometry, MsoaRecord> | null;
  pmtilesUrl?: string;
  onSelect: (record: MsoaRecord | undefined) => void;
  flyTo?: { lng: number; lat: number } | null;
  visibility: LayerVisibility;
  colourMode: "price" | "pci";
};

const CONSTRAINT_LAYER_META: Array<{
  id: string;
  field: keyof MsoaRecord;
  colour: string;
  scaleMax: number;
  visible: (v: LayerVisibility) => boolean;
}> = [
  { id: "green-belt", field: "green_belt_pct", colour: "#22c55e", scaleMax: 100, visible: (v) => v.greenBelt },
  { id: "conservation-area", field: "conservation_area_pct", colour: "#f59e0b", scaleMax: 100, visible: (v) => v.conservationArea },
  { id: "listed-building", field: "listed_buildings_density", colour: "#a855f7", scaleMax: 15, visible: (v) => v.listedBuilding },
  { id: "flood-risk", field: "flood_risk_pct", colour: "#38bdf8", scaleMax: 100, visible: (v) => v.floodRiskZone },
  { id: "article-4", field: "article4_present", colour: "#f43f5e", scaleMax: 1, visible: (v) => v.article4Direction },
  { id: "brownfield", field: "brownfield_pct", colour: "#78716c", scaleMax: 100, visible: (v) => v.brownfieldLand },
  { id: "aonb", field: "aonb_pct", colour: "#059669", scaleMax: 100, visible: (v) => v.aonb },
  { id: "national-park", field: "national_park_pct", colour: "#15803d", scaleMax: 100, visible: (v) => v.nationalPark },
  { id: "sssi", field: "sssi_pct", colour: "#7c3aed", scaleMax: 100, visible: (v) => v.sssi },
  { id: "scheduled-monument", field: "scheduled_monuments_density", colour: "#db2777", scaleMax: 10, visible: (v) => v.scheduledMonument },
  { id: "tpo", field: "tpo_density", colour: "#65a30d", scaleMax: 10, visible: (v) => v.treePreservationZone },
  { id: "world-heritage", field: "world_heritage_site_pct", colour: "#0891b2", scaleMax: 100, visible: (v) => v.worldHeritageSite },
];

let protocolRegistered = false;

function ensurePmtilesProtocol() {
  if (protocolRegistered) return;
  const protocol = new Protocol();
  maplibregl.addProtocol("pmtiles", protocol.tile);
  protocolRegistered = true;
}

function formatCurrency(value: number) {
  return `£${Math.round(value).toLocaleString()}`;
}

export function Map({ featureCollection, pmtilesUrl, onSelect, flyTo, visibility, colourMode }: Props) {
  const mapRef = useRef<MapRef>(null);
  const hoveredId = useRef<string | number | null>(null);
  const [tooltip, setTooltip] = useState<{
    x: number;
    y: number;
    name: string;
    price: number;
    pci: number;
  } | null>(null);

  const usePmtiles = !!pmtilesUrl;

  useEffect(() => {
    if (usePmtiles) ensurePmtilesProtocol();
  }, [usePmtiles]);

  useEffect(() => {
    if (flyTo && mapRef.current) {
      mapRef.current.flyTo({ center: [flyTo.lng, flyTo.lat], zoom: 12, duration: 1400 });
    }
  }, [flyTo]);

  const fillColor = useMemo<ExpressionSpecification>(() => {
    const stops = colourMode === "price" ? choroplethStops : pciStops;
    const field = colourMode === "price" ? "median_price" : "pci_score";
    return [
      "step",
      ["get", field],
      stops[0][1],
      ...stops.slice(1).flatMap(([val, col]) => [val, col]),
    ] as ExpressionSpecification;
  }, [colourMode]);

  const baseFillLayer = useMemo<FillLayerDef>(
    () => ({
      id: "msoa-fill",
      type: "fill",
      ...(usePmtiles ? { "source-layer": "msoa_enriched" } : {}),
      paint: {
        "fill-color": fillColor,
        "fill-opacity": [
          "case",
          ["boolean", ["feature-state", "hover"], false],
          0.95,
          0.75,
        ],
      },
    }),
    [fillColor, usePmtiles]
  );

  const constraintLayers = useMemo<FillLayerDef[]>(
    () =>
      CONSTRAINT_LAYER_META.map(({ id, field, colour, scaleMax, visible }) => ({
        id: `constraint-${id}`,
        type: "fill",
        ...(usePmtiles ? { "source-layer": "msoa_enriched" } : {}),
        paint: {
          "fill-color": colour,
          "fill-opacity": visible(visibility)
            ? ([
                "interpolate",
                ["linear"],
                ["to-number", ["get", field as string], 0],
                0,
                0,
                scaleMax,
                0.35,
              ] as ExpressionSpecification)
            : 0,
        },
      })),
    [visibility, usePmtiles]
  );

  const outlineLayer = useMemo<LineLayerDef>(
    () => ({
      id: "msoa-outline",
      type: "line",
      ...(usePmtiles ? { "source-layer": "msoa_enriched" } : {}),
      paint: { "line-color": "#64748b", "line-width": 0.6 },
    }),
    [usePmtiles]
  );

  const setHoveredFeature = useCallback((nextFeature: MapGeoJSONFeature | null) => {
    const map = mapRef.current?.getMap();
    if (!map) return;
    if (hoveredId.current !== null) {
      map.setFeatureState({ source: "msoa-source", id: hoveredId.current }, { hover: false });
    }
    hoveredId.current = nextFeature?.id ?? null;
    if (hoveredId.current !== null) {
      map.setFeatureState({ source: "msoa-source", id: hoveredId.current }, { hover: true });
    }
  }, []);

  const handleClick = useCallback(
    (evt: MapLayerMouseEvent) => {
      const feature = evt.features?.[0];
      if (!feature?.properties) {
        onSelect(undefined);
        return;
      }
      onSelect(feature.properties as unknown as MsoaRecord);
    },
    [onSelect]
  );

  const handleMouseMove = useCallback(
    (evt: MapLayerMouseEvent) => {
      const feature = evt.features?.[0] as MapGeoJSONFeature | undefined;
      setHoveredFeature(feature ?? null);
      if (feature?.properties) {
        const p = feature.properties as Partial<MsoaRecord>;
        setTooltip({
          x: evt.point.x + 16,
          y: evt.point.y + 16,
          name: p.msoa_name ?? "Unknown area",
          price: Number(p.median_price ?? 0),
          pci: Number(p.pci_score ?? 0),
        });
      } else {
        setTooltip(null);
      }
    },
    [setHoveredFeature]
  );

  const handleMouseLeave = useCallback(() => {
    setHoveredFeature(null);
    setTooltip(null);
  }, [setHoveredFeature]);

  const renderSource = () => {
    if (usePmtiles) {
      return (
        <Source id="msoa-source" type="vector" url={`pmtiles://${pmtilesUrl}`}>
          <Layer {...baseFillLayer} />
          {constraintLayers.map((layer) => (
            <Layer key={layer.id} {...layer} />
          ))}
          <Layer {...outlineLayer} />
        </Source>
      );
    }
    if (!featureCollection) return null;
    return (
      <Source id="msoa-source" type="geojson" data={featureCollection} generateId>
        <Layer {...baseFillLayer} />
        {constraintLayers.map((layer) => (
          <Layer key={layer.id} {...layer} />
        ))}
        <Layer {...outlineLayer} />
      </Source>
    );
  };

  return (
    <div style={{ position: "relative", width: "100%", height: "100%" }}>
      <MapGL
        ref={mapRef}
        initialViewState={{ longitude: -1.5, latitude: 52.9, zoom: 5.7 }}
        style={{ width: "100%", height: "100%" }}
        mapStyle="https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json"
        onClick={handleClick}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        interactiveLayerIds={["msoa-fill"]}
        cursor="pointer"
      >
        {renderSource()}
      </MapGL>
      {tooltip && (
        <div
          className="card"
          style={{
            position: "absolute",
            top: tooltip.y,
            left: tooltip.x,
            pointerEvents: "none",
            minWidth: 190,
            padding: "0.55rem 0.65rem",
          }}
        >
          <div style={{ fontSize: "0.85rem", fontWeight: 700 }}>{tooltip.name}</div>
          <div className="label">Median price: {formatCurrency(tooltip.price)}</div>
          <div className="label">PCI score: {tooltip.pci.toFixed(1)}</div>
        </div>
      )}
    </div>
  );
}
