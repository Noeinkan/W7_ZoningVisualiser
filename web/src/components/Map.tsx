"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import MapGL, { Layer, MapRef, Source } from "react-map-gl/maplibre";
import "maplibre-gl/dist/maplibre-gl.css";
import type { FeatureCollection, Polygon } from "geojson";
import type { MapLayerMouseEvent } from "maplibre-gl";
import { MsoaRecord } from "@/types";
import { choroplethStops } from "@/lib/colours";

type Props = {
  featureCollection: FeatureCollection<Polygon, MsoaRecord>;
  onSelect: (record: MsoaRecord | undefined) => void;
  flyTo?: { lng: number; lat: number } | null;
};

export function Map({ featureCollection, onSelect, flyTo }: Props) {
  const mapRef = useRef<MapRef>(null);

  useEffect(() => {
    if (flyTo && mapRef.current) {
      mapRef.current.flyTo({ center: [flyTo.lng, flyTo.lat], zoom: 12, duration: 1400 });
    }
  }, [flyTo]);

  const fillColor = useMemo(
    () => [
      "step",
      ["get", "median_price"],
      choroplethStops[0][1],
      ...choroplethStops.slice(1).flatMap(([val, col]) => [val, col]),
    ],
    []
  );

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

  return (
    <MapGL
      ref={mapRef}
      initialViewState={{ longitude: -1.5, latitude: 52.9, zoom: 5.7 }}
      style={{ width: "100%", height: "100vh" }}
      mapStyle="https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json"
      onClick={handleClick}
      interactiveLayerIds={["msoa-fill"]}
      cursor="pointer"
    >
      <Source id="msoa-source" type="geojson" data={featureCollection}>
        <Layer
          id="msoa-fill"
          type="fill"
          paint={{
            "fill-color": fillColor as never,
            "fill-opacity": [
              "case",
              ["boolean", ["feature-state", "hover"], false],
              0.92,
              0.72,
            ] as never,
          }}
        />
        <Layer
          id="msoa-outline"
          type="line"
          paint={{ "line-color": "#64748b", "line-width": 0.6 }}
        />
      </Source>
    </MapGL>
  );
}
