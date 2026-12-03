"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import Map, { Layer, Marker, NavigationControl, Source } from "react-map-gl/maplibre";
import type { MapLayerMouseEvent, MapRef } from "react-map-gl/maplibre";
import type { FeatureCollection, Polygon as GeoPolygon } from "geojson";
import "maplibre-gl/dist/maplibre-gl.css";
import { measure } from "@/lib/garden/geometry";
import { closedRing, countryViews, designPlot, inCountry, plotAt, plotBounds, validatePlot } from "@/lib/garden/plot";
import type { Coordinate, Country, GeoRing, Plot, ConceptStyle, PlotOrigin } from "@/lib/garden/plot";
import { zoneTypes } from "@/lib/garden/model";
import { importPlots, readItalianParcels } from "@/lib/garden/plot-data";
import { number } from "./controls";

type Mode = "select" | "trace-plot" | "trace-building";
type BuildingLookup = { state: "idle" | "pending" | "loaded" | "unavailable"; rings: GeoRing[]; source?: "overpass" | "openfreemap" };
type Concept = NonNullable<ReturnType<typeof designPlot>>;

const baseMap = {
  version: 8 as const,
  sources: {
    osm: {
      type: "raster" as const,
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      maxzoom: 19,
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
    },
  },
  layers: [{ id: "osm", type: "raster" as const, source: "osm" }],
};

function layerData(rings: { ring: GeoRing; holes?: GeoRing[]; fill?: string }[]): FeatureCollection<GeoPolygon> {
  return { type: "FeatureCollection", features: rings.map(({ ring, holes, fill }) => ({
    type: "Feature", properties: fill ? { fill } : {}, geometry: {
      type: "Polygon", coordinates: [closedRing(ring), ...(holes ?? []).map(closedRing)],
    },
  })) };
}

export function PlotCapture({ onClose, onUse }: {
  onClose: () => void;
  onUse: (concept: Concept, origin: PlotOrigin, style: ConceptStyle) => void;
}) {
  const map = useRef<MapRef>(null);
  const parcelRequest = useRef<AbortController | null>(null);
  const placeRequest = useRef<AbortController | null>(null);
  const [country, setCountry] = useState<Country>("gb");
  const [query, setQuery] = useState("");
  const [pin, setPin] = useState<Coordinate>();
  const [mode, setMode] = useState<Mode>("select");
  const [draft, setDraft] = useState<GeoRing>([]);
  const [imports, setImports] = useState<Plot[]>([]);
  const [importedBuildings, setImportedBuildings] = useState<GeoRing[]>([]);
  const [manualBuildings, setManualBuildings] = useState<GeoRing[]>([]);
  const [lookup, setLookup] = useState<BuildingLookup>({ state: "idle", rings: [] });
  const [plot, setPlot] = useState<Plot>();
  const [style, setStyle] = useState<ConceptStyle>("modern");
  const [error, setError] = useState("");
  const [searching, setSearching] = useState(false);
  const [parcelLoading, setParcelLoading] = useState(false);
  const [mapError, setMapError] = useState(false);
  const [reviewed, setReviewed] = useState(false);

  useEffect(() => () => {
    parcelRequest.current?.abort();
    placeRequest.current?.abort();
  }, []);

  useEffect(() => {
    if (!plot) return;
    const abort = new AbortController();
    const box = plotBounds(plot.ring).flat().map((value) => value.toFixed(6)).join(",");
    const params = new URLSearchParams({ kind: "buildings", country, box });
    fetch("/api/garden/plot-data?" + params, { signal: abort.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Building lookup failed.");
        return await response.json() as Pick<BuildingLookup, "rings" | "source">;
      })
      .then((data) => { if (!abort.signal.aborted) setLookup({ state: "loaded", ...data }); })
      .catch(() => { if (!abort.signal.aborted) setLookup({ state: "unavailable", rings: [] }); });
    return () => abort.abort();
  }, [plot, country]);

  const buildings = useMemo(() => [...lookup.rings, ...importedBuildings, ...manualBuildings], [lookup.rings, importedBuildings, manualBuildings]);
  const plotPreview = useMemo(() => plot && lookup.state !== "pending" ? designPlot(plot, buildings, style) : null,
    [plot, buildings, style, lookup.state]);
  useEffect(() => setReviewed(false), [plot, buildings]);
  const drawPolygon = draft.length >= 3 ? layerData([{ ring: draft }]) : layerData([]);

  function resetMap(next: Country) {
    parcelRequest.current?.abort();
    placeRequest.current?.abort();
    setCountry(next);
    setPlot(undefined);
    setPin(undefined);
    setDraft([]);
    setMode("select");
    setError("");
    setQuery("");
    setMapError(false);
    setSearching(false);
    setParcelLoading(false);
    setImports([]);
    setImportedBuildings([]);
    setManualBuildings([]);
    setLookup({ state: "idle", rings: [] });
  }

  async function search(event: FormEvent) {
    event.preventDefault();
    const value = query.trim();
    setError("");
    const coordinatePattern = /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/;
    const coordinates = coordinatePattern.exec(value);
    placeRequest.current?.abort();
    const request = new AbortController();
    placeRequest.current = request;
    setSearching(true);
    try {
      let point: Coordinate;
      if (coordinates) point = [Number(coordinates[2]), Number(coordinates[1])];
      else if (country === "gb") {
        const response = await fetch("https://api.postcodes.io/postcodes/" + encodeURIComponent(value), { signal: request.signal });
        if (!response.ok) throw new Error("Postcode lookup failed.");
        const data = await response.json();
        point = [data.result?.longitude, data.result?.latitude];
      } else {
        setError("Enter latitude and longitude, separated by a comma, or browse the map.");
        return;
      }
      if (!inCountry(point, country)) throw new Error("Coordinates outside the selected region.");
      if (request.signal.aborted) return;
      setPin(point);
      map.current?.flyTo({ center: point, zoom: 17.5, duration: 600 });
    } catch {
      if (!request.signal.aborted) setError("Location not found. Check the postcode or latitude and longitude.");
    } finally {
      if (!request.signal.aborted) setSearching(false);
    }
  }

  function choose(next: Plot) {
    const invalid = validatePlot(next.ring);
    if (invalid) {
      setError(invalid);
      return;
    }
    setError("");
    if (plot && plot.id === next.id && plot.source === next.source && JSON.stringify(plot.ring) === JSON.stringify(next.ring)) return;
    setPlot(next);
    setManualBuildings([]);
    setLookup({ state: "pending", rings: [] });
    map.current?.fitBounds(plotBounds(next.ring), { padding: 64, maxZoom: 19, duration: 500 });
  }

  async function handleClick(event: MapLayerMouseEvent) {
    const point: Coordinate = [event.lngLat.lng, event.lngLat.lat];
    if (mode !== "select") {
      if (draft.length < 100) setDraft([...draft, point]);
      return;
    }
    setError("");
    parcelRequest.current?.abort();
    setParcelLoading(false);
    const imported = plotAt(point, imports);
    if (imported) {
      choose(imported);
      return;
    }
    if (country === "gb") {
      setError("Trace the boundary or click an imported plot.");
      return;
    }
    if (event.target.getZoom() < 16) {
      setError("Zoom in to street level before selecting a plot.");
      return;
    }
    await lookupParcel(point);
  }

  async function lookupParcel(point: Coordinate) {
    parcelRequest.current?.abort();
    setError("");
    const request = new AbortController();
    parcelRequest.current = request;
    setParcelLoading(true);
    try {
      const params = new URLSearchParams({ kind: "parcel", country, point: point.map((value) => value.toFixed(6)).join(",") });
      const response = await fetch("/api/garden/plot-data?" + params, { signal: request.signal });
      if (!response.ok) throw new Error("Cadastral lookup failed.");
      const { xml } = await response.json();
      const polygons = readItalianParcels(new DOMParser().parseFromString(xml, "application/xml"));
      const selected = plotAt(point, polygons);
      if (request.signal.aborted) return;
      if (selected) choose(selected);
      else setError("No cadastral outline covers this point. Try another location or trace the plot.");
    } catch {
      if (!request.signal.aborted) setError("The Italian cadastral service is unavailable. You can trace the plot.");
    } finally {
      if (!request.signal.aborted) setParcelLoading(false);
    }
  }

  function startTrace(next: Mode) {
    parcelRequest.current?.abort();
    setParcelLoading(false);
    setMode(next);
    setDraft([]);
    setError("");
  }

  function finishTrace() {
    const invalid = validatePlot(draft);
    if (invalid) {
      setError(invalid);
      return;
    }
    if (mode === "trace-plot") choose({ id: "Traced plot", ring: draft, exclusions: [], source: "traced" });
    if (mode === "trace-building") setManualBuildings([...manualBuildings, draft]);
    startTrace("select");
  }

  async function upload(file: File) {
    setError("");
    try {
      if (file.size > 5_000_000) throw new Error("Use a local GeoJSON extract under 5 MB.");
      const { plots, buildings: existingBuildings } = importPlots(JSON.parse(await file.text()));
      const available = plots.filter((item) => item.ring.every((point) => inCountry(point, country)) && !validatePlot(item.ring));
      if (!available.length) throw new Error("Import WGS 84 GeoJSON with valid garden-size plots in the selected region.");
      setImports(available);
      setImportedBuildings(existingBuildings);
      startTrace("select");
      if (available.length === 1) choose(available[0]);
      else map.current?.fitBounds(plotBounds(available.flatMap(({ ring }) => ring)), { padding: 50, maxZoom: 19, duration: 500 });
    } catch (problem) {
      setError(problem instanceof SyntaxError ? "This file is not valid GeoJSON." : (problem as Error).message);
    }
  }

  const location = countryViews[country];
  return (
    <section className="garden-plot-workbench" aria-label="Find a garden plot">
      <div className="garden-plot-map garden-sidebar">
        <div className="garden-plan-toolbar">
          <h2>Plot map</h2>
          <div className="garden-inline-actions">
            <button type="button" className="garden-button" disabled={mode !== "select"} onClick={() => startTrace("trace-plot")}>Trace plot</button>
            <button type="button" className="garden-button" disabled={!plot || mode !== "select"} onClick={() => startTrace("trace-building")}>Trace building</button>
          </div>
        </div>
        {mode !== "select" && <div className="garden-drawing-bar">
          <div><strong>{mode === "trace-plot" ? "Trace the plot boundary" : "Trace a building to exclude"}</strong>
            <p>Click each corner on the map and finish the outline.</p></div>
          <div>
            <button type="button" className="garden-button" disabled={!draft.length} onClick={() => setDraft(draft.slice(0, -1))}>Undo point</button>
            <button type="button" className="garden-button" onClick={() => startTrace("select")}>Cancel</button>
            <button type="button" className="garden-button garden-primary" disabled={draft.length < 3} onClick={finishTrace}>Finish outline</button>
          </div>
        </div>}
        <div className="garden-plot-map-frame" aria-label="Map of selectable plots">
          <Map key={country} ref={map} mapStyle={baseMap}
            initialViewState={{ longitude: location.longitude, latitude: location.latitude, zoom: location.zoom }}
            maxBounds={location.maxBounds} maxZoom={21} minZoom={4}
            cursor={mode === "select" ? "pointer" : "crosshair"}
            onError={() => setMapError(true)} onClick={handleClick}>
            <NavigationControl position="top-right" showCompass={false} />
            {pin && <Marker longitude={pin[0]} latitude={pin[1]} color="#335f45" />}
            <Source id="imported-plots" type="geojson" data={layerData(imports.map((item) => ({ ring: item.ring, holes: item.exclusions })))}>
              <Layer id="import-outline" type="line" paint={{ "line-color": "#254833", "line-width": 2 }} />
            </Source>
            <Source id="chosen-plot" type="geojson" data={layerData(plot ? [{ ring: plot.ring, holes: plot.exclusions }] : [])}>
              <Layer id="chosen-fill" type="fill" paint={{ "fill-color": "#eedfaa", "fill-opacity": .37 }} />
              <Layer id="chosen-line" type="line" paint={{ "line-color": "#6b5227", "line-width": 3 }} />
            </Source>
            <Source id="plot-buildings" type="geojson" data={layerData(buildings.map((ring) => ({ ring })))}>
              <Layer id="building-fill" type="fill" paint={{ "fill-color": "#854736", "fill-opacity": .45 }} />
              <Layer id="building-outline" type="line" paint={{ "line-color": "#854736", "line-width": 1 }} />
            </Source>
            <Source id="proposed-zones" type="geojson" data={layerData((plotPreview?.previewZones ?? [])
              .map(({ ring, type }) => ({ ring, fill: zoneTypes[type].colour })))}>
              <Layer id="proposed-fill" type="fill" paint={{ "fill-color": ["get", "fill"], "fill-opacity": .7 }} />
              <Layer id="proposed-outline" type="line" paint={{ "line-color": "#235529", "line-width": 1 }} />
            </Source>
            <Source id="plot-draft" type="geojson" data={drawPolygon}>
              <Layer id="draft-fill" type="fill" paint={{ "fill-color": "#f4c957", "fill-opacity": .3 }} />
              <Layer id="draft-line" type="line" paint={{ "line-color": "#ae6727", "line-width": 3 }} />
            </Source>
            <Source id="plot-draft-points" type="geojson" data={{
              type: "FeatureCollection", features: draft.map((coordinates) => ({
                type: "Feature", properties: {}, geometry: { type: "Point", coordinates },
              })),
            }}><Layer id="draft-points" type="circle" paint={{ "circle-radius": 5, "circle-color": "#ae6727", "circle-stroke-color": "#fff", "circle-stroke-width": 1 }} /></Source>
          </Map>
        </div>
        {error && <p className="garden-error" role="alert">{error}</p>}
        {mapError && <p className="garden-hint garden-plot-map-note">Some map tiles could not load. Importing a plot or using the measured editor still works.</p>}
      </div>
      <aside className="garden-sidebar garden-plot-tools" aria-label="Plot capture controls">
        <h2>Find a plot</h2>
        <label className="garden-field">Country
          <select value={country} onChange={(event) => resetMap(event.target.value as Country)}>
            <option value="gb">United Kingdom</option><option value="it">Italy</option>
          </select>
        </label>
        <form onSubmit={search} className="garden-place-search">
          <label className="garden-field">{country === "gb" ? "Postcode or coordinates" : "Coordinates"}
            <input required placeholder={country === "gb" ? "Postcode or latitude, longitude" : "Latitude, longitude"}
              value={query} onChange={(event) => setQuery(event.target.value)} />
          </label>
          <button className="garden-button" type="submit" disabled={searching}>{searching ? "Finding…" : "Find location"}</button>
          {pin && country === "it" && <button className="garden-button" type="button"
            disabled={mode !== "select" || parcelLoading} onClick={() => lookupParcel(pin)}>Select parcel at pin</button>}
        </form>
        <p className="garden-hint">{country === "gb"
          ? "Postcodes locate the neighbourhood. Import a plot boundary or trace the plot on the map."
          : "Zoom in and click the parcel you want to select. You can also trace the boundary or import a local file."}</p>
        <label className="garden-field">Import plot GeoJSON
          <input type="file" accept=".geojson,.json,application/geo+json" onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            if (file) void upload(file);
            event.currentTarget.value = "";
          }} />
        </label>
        {parcelLoading && <p role="status">Looking up the cadastral parcel…</p>}
        {plot && <div className="garden-plot-selection">
          <h3>{plot.id}</h3>
          {plot.source === "italian-cadastre" && <p className="garden-hint">
            <a href="https://www.dati.gov.it/node/view-dataset/dataset?id=8a269e6e-fd68-4d3b-88e9-a2a7d9ac6f59">Agenzia delle Entrate, CC BY 4.0</a>. Outline processed for concept design.
          </p>}
          {lookup.state === "pending" && <p role="status">Looking up mapped buildings…</p>}
          {lookup.state === "unavailable" && <p className="garden-hint">Building lookup is unavailable. Trace any buildings before using the concept.</p>}
          {lookup.state === "loaded" && <p className="garden-hint">{lookup.rings.length
            ? "Review the mapped building footprints. Trace any missing structures."
            : "No mapped buildings were found. Trace any existing structures."}
            {lookup.source === "openfreemap" && <> Footprints from <a href="https://openfreemap.org/">OpenFreeMap</a> and OpenMapTiles, using OpenStreetMap data.</>}
          </p>}
          {manualBuildings.length > 0 && <button type="button" className="garden-text-button"
            onClick={() => setManualBuildings(manualBuildings.slice(0, -1))}>Remove last traced building</button>}
          <label className="garden-field">Concept style
            <select value={style} onChange={(event) => setStyle(event.target.value as ConceptStyle)}>
              <option value="economical">Economical</option><option value="modern">Modern</option><option value="natural">Natural</option>
            </select>
          </label>
          {plotPreview && <>
            <p><strong>{number(measure(plotPreview.site).area)} m²</strong> site · {plotPreview.zones.length} proposed areas</p>
            <label className="garden-plot-review">
              <input type="checkbox" checked={reviewed} onChange={(event) => setReviewed(event.target.checked)} />
              I’ve reviewed the existing buildings and exclusions.
            </label>
            <button className="garden-button garden-primary" type="button" disabled={!reviewed || mode !== "select"}
              onClick={() => onUse(plotPreview, { id: plot.id, country, source: plot.source }, style)}>Use this site</button>
          </>}
        </div>}
        <button type="button" className="garden-text-button" onClick={onClose}>Back to measured editor</button>
      </aside>
    </section>
  );
}
