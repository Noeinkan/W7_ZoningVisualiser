"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { estimate } from "@/lib/garden/costs";
import { contains, MAX_POINTS, measure, overlaps, validatePolygon } from "@/lib/garden/geometry";
import type { Point, Polygon } from "@/lib/garden/geometry";
import { generate } from "@/lib/garden/generate";
import { createZone, validateZone, zoneTypes } from "@/lib/garden/model";
import { layoutSettings } from "@/lib/garden/layout";
import type { LayoutSettings } from "@/lib/garden/layout";
import type { Zone, ZoneType } from "@/lib/garden/model";
import { blank, example, restore, storageKey } from "@/lib/garden/project";
import type { Project } from "@/lib/garden/project";
import { quantities } from "@/lib/garden/quantities";
import { CostPanel } from "./Estimate";
import { DimensionsForm, money, number, ZoneControls } from "./controls";
import { Plan } from "./Plan";
import { GardenGenerator } from "./GardenGenerator";
const PlotCapture = dynamic(() => import("./PlotCapture").then((module) => module.PlotCapture), {
  ssr: false,
  loading: () => <p className="garden-plot-loading" role="status">Loading plot map…</p>,
});

type Drawing = { kind: "site" } | { kind: "add"; type: ZoneType } | { kind: "edit"; id: string };
const types = Object.keys(zoneTypes) as ZoneType[];

export function GardenStudio({ initialView = "generate" }: { initialView?: "generate" | "edit" } = {}) {
  const [project, setProject] = useState<Project>(example);
  const [active, setActive] = useState<string | null>(example.zones[0].id);
  const [ready, setReady] = useState(false);
  const [storageMessage, setStorageMessage] = useState("");
  const [drawing, setDrawing] = useState<Drawing | null>(null);
  const [draft, setDraft] = useState<Polygon>([]);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<"edit" | "estimate">("edit");
  const [newType, setNewType] = useState<ZoneType>("planting");
  const [zoom, setZoom] = useState(1);
  const [findingPlot, setFindingPlot] = useState(false);
  const [view, setView] = useState(initialView);
  const generating = view === "generate" && !!project.site;

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const restored = restore(saved);
        setProject(restored);
        setActive(restored.zones[0]?.id ?? null);
      }
    } catch {
      setStorageMessage("The saved plan could not be restored. The example is shown.");
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(project));
    } catch {
      setStorageMessage("This browser could not save the plan.");
    }
  }, [project, ready]);

  const scene = useMemo(() => project.zones.map((zone) => ({ zone, ...generate(zone) })), [project.zones]);
  const takeoff = useMemo(() => quantities(scene), [scene]);
  const costs = useMemo(() => estimate(takeoff, project.rates, project.allowance),
    [takeoff, project.rates, project.allowance]);
  const site = project.site && measure(project.site);
  const selected = scene.find(({ zone }) => zone.id === active);
  const usedArea = project.zones.reduce((total, zone) => total + measure(zone.outline).area, 0);
  const elementCount = scene.reduce((total, entry) => total + entry.elements.length, 0);

  function select(id: string | null) {
    if (drawing) return;
    setActive(id);
    setTab("edit");
    setError("");
  }

  function stopDrawing() {
    setDrawing(null);
    setDraft([]);
    setError("");
  }

  function startDrawing(next: Drawing) {
    setTab("edit");
    setDrawing(next);
    setDraft([]);
    setError("");
  }

  function addPoint(point: Point) {
    if (draft.length >= MAX_POINTS) {
      setError("Use up to 100 corners per shape.");
      return;
    }
    const last = draft.at(-1);
    if (last?.x === point.x && last.y === point.y) return;
    const first = draft[0];
    if (first?.x === point.x && first.y === point.y) {
      if (draft.length >= 3) finishDrawing();
      return;
    }
    setDraft([...draft, point]);
    setError("");
  }

  function applySite(outline: Polygon) {
    const problem = validatePolygon(outline);
    if (problem) {
      setError(problem);
      return false;
    }
    const outside = project.zones.find((zone) => !contains(outline, zone.outline));
    if (outside) {
      setError(`The boundary must still contain ${outside.name}. Edit or remove that zone first.`);
      return false;
    }
    setProject({ ...project, site: outline });
    setZoom(1);
    setError("");
    return true;
  }

  function applyZone(outline: Polygon, change: Exclude<Drawing, { kind: "site" }>) {
    if (!project.site) return false;
    const existingId = change.kind === "edit" ? change.id : null;
    const type = change.kind === "add" ? change.type : project.zones.find(({ id }) => id === existingId)?.type;
    const problem = validateZone(outline, project.site, project.zones.filter((zone) => zone.id !== existingId)) ??
      (type !== "retained" && project.exclusions?.some((boundary) => overlaps(boundary, outline))
        ? "Keep the zone clear of existing buildings and exclusions." : undefined);
    if (problem) {
      setError(problem);
      return false;
    }
    if (change.kind === "add") {
      const zone = createZone(crypto.randomUUID(), change.type, outline);
      setProject({ ...project, zones: [...project.zones, zone] });
      setActive(zone.id);
    } else {
      updateZone(change.id, { outline });
      setActive(change.id);
    }
    setError("");
    return true;
  }

  function finishDrawing() {
    if (!drawing) return;
    const saved = drawing.kind === "site" ? applySite(draft) : applyZone(draft, drawing);
    if (saved) stopDrawing();
  }

  function updateZone(id: string, update: Partial<Zone>) {
    setProject((current) => ({
      ...current, zones: current.zones.map((zone) => zone.id === id ? { ...zone, ...update } : zone),
    }));
  }

  function setNewPlan(next: Project) {
    if (project.site && !window.confirm("Replace this plan and its rates?")) return;
    setProject(next);
    setView("edit");
    setZoom(1);
    setTab("edit");
    setActive(next.zones[0]?.id ?? null);
    stopDrawing();
  }

  function applyLayout(zones: Zone[], layout: LayoutSettings) {
    if (project.zones.some(({ type }) => type !== "retained") &&
      !window.confirm("Replace the proposed zones with this layout?")) return;
    setProject((current) => ({ ...current, zones, layout }));
    setActive(zones[0]?.id ?? null);
    setView("edit");
    setTab("edit");
    setZoom(1);
  }

  return (
    <main className="garden-app">
      <header className="garden-intro">
        <h1>{generating && !findingPlot ? "Garden generator" : "Garden concept"}</h1>
        <div className="garden-actions">
          {!findingPlot && <>
            <button className="garden-button garden-primary" type="button" disabled={!!drawing}
              onClick={() => setFindingPlot(true)}>Find a plot</button>
            <button className="garden-button" type="button" onClick={() => setNewPlan(blank)}>New plan</button>
            <button className="garden-button" type="button" disabled={!project.site || !!drawing}
              onClick={() => setView(generating ? "edit" : "generate")}>{generating ? "Edit plan" : "Generate layout"}</button>
            {!generating && <button className="garden-button" type="button"
              onClick={() => setTab(tab === "estimate" ? "edit" : "estimate")}>
              {tab === "estimate" ? "Back to edit" : "View estimate"}
            </button>}
          </>}
        </div>
      </header>
      {findingPlot ? <PlotCapture onClose={() => setFindingPlot(false)} onUse={({ site, exclusions }, origin, style) => {
        if (project.site && !window.confirm("Replace this plan with the selected site? Unit rates will be kept.")) return;
        setProject({ ...project, site, exclusions, zones: [], origin, layout: layoutSettings(style) });
        setActive(null);
        setView("generate");
        setTab("edit");
        setZoom(1);
        stopDrawing();
        setFindingPlot(false);
      }} /> : generating ? (ready ? <GardenGenerator project={project} onApply={applyLayout} /> :
        <div className="garden-canvas-message" role="status">Loading saved site…</div>) :
      <div className="garden-workbench">
        <aside className="garden-sidebar garden-layers" aria-label="Site and zones">
          <section>
            <div className="garden-section-heading"><h2>Site</h2></div>
            <button className={"garden-site-option" + (!active && tab === "edit" ? " garden-chosen" : "")}
              type="button" disabled={!!drawing} onClick={() => select(null)}>
              <span className="garden-boundary-key" aria-hidden="true" /> Site boundary
              <small>{site ? number(site.area) + " m²" : "Set up"}</small>
            </button>
            {project.origin && <p className="garden-plot-origin garden-hint">
              {project.origin.country === "it" ? "Italy" : "United Kingdom"} · {project.origin.id}
              {project.origin.source === "italian-cadastre" && <>
                <br /><a href="https://www.dati.gov.it/node/view-dataset/dataset?id=8a269e6e-fd68-4d3b-88e9-a2a7d9ac6f59">Agenzia delle Entrate, CC BY 4.0</a>
              </>}
            </p>}
          </section>
          <section className="garden-zone-section">
            <div className="garden-section-heading"><h2>Zones</h2><span>{project.zones.length}</span></div>
            {project.zones.length > 0 ? <ul className="garden-zone-list">
              {project.zones.map((zone) => (
                <li key={zone.id}>
                  <button type="button" disabled={!!drawing} aria-pressed={zone.id === active}
                    onClick={() => select(zone.id)} className={"garden-zone-option" + (zone.id === active ? " garden-chosen" : "")}>
                    <span className="garden-swatch" style={{ background: zoneTypes[zone.type].colour }} aria-hidden="true" />
                    <span>{zone.name || zoneTypes[zone.type].label}</span>
                    <small>{number(measure(zone.outline).area)} m²</small>
                  </button>
                </li>
              ))}
            </ul> : <p className="garden-hint">Your zones will appear here.</p>}
            <div className="garden-add-zone">
              <label className="garden-field">Zone type<select disabled={!site || !!drawing} value={newType}
                onChange={(event) => setNewType(event.target.value as ZoneType)}>
                {types.map((type) => <option key={type} value={type}>{zoneTypes[type].label}</option>)}
              </select></label>
              <button className="garden-button garden-primary" type="button" disabled={!site || !!drawing || project.zones.length >= 60}
                onClick={() => startDrawing({ kind: "add", type: newType })}>
                <span aria-hidden="true">＋</span> Draw zone
              </button>
            </div>
          </section>
          <div className="garden-sidebar-footer">
            <button type="button" className="garden-text-button" onClick={() => setNewPlan(example)}>Load example</button>
            {storageMessage && <p className="garden-hint">{storageMessage}</p>}
          </div>
        </aside>

        <section className="garden-workspace" aria-labelledby="garden-plan-heading">
          <div className="garden-plan-toolbar">
            <h2 id="garden-plan-heading"><span aria-hidden="true">▦</span> Site plan</h2>
            <div className="garden-zoom" aria-label="Zoom controls">
              <button type="button" aria-label="Zoom out" disabled={zoom <= .35}
                onClick={() => setZoom(Math.max(.35, zoom / 1.3))}>−</button>
              <button type="button" onClick={() => setZoom(1)}>Fit</button>
              <button type="button" aria-label="Zoom in" disabled={zoom >= 3}
                onClick={() => setZoom(Math.min(3, zoom * 1.3))}>+</button>
            </div>
          </div>
          {drawing && <div className="garden-drawing-bar">
            <div><strong>{drawing.kind === "site" ? "Draw site boundary" :
              drawing.kind === "add" ? "Draw " + zoneTypes[drawing.type].label.toLowerCase() : "Redraw zone"}</strong>
              <p id="garden-drawing-help">Add corners on the plan, then finish the outline. Drawing snaps to 0.5 m.</p>
            </div>
            <div>
              <button type="button" className="garden-button" disabled={!draft.length}
                onClick={() => { setDraft(draft.slice(0, -1)); setError(""); }}>Undo point</button>
              <button type="button" className="garden-button" onClick={stopDrawing}>Cancel</button>
              <button type="button" className="garden-button garden-primary" disabled={draft.length < 3}
                onClick={finishDrawing}>Finish outline</button>
            </div>
          </div>}
          <Plan site={project.site} zones={scene} active={active} drawing={!!drawing} draft={draft}
            zoom={zoom} onPoint={addPoint} onSelect={select} />
          {error && <p className="garden-error" role="alert">{error}</p>}
          <div className="garden-metrics" aria-label="Plan measurements">
            <div><span>Site area</span><strong>{site ? number(site.area) + " m²" : "—"}</strong></div>
            <div><span>Site perimeter</span><strong>{site ? number(site.perimeter) + " m" : "—"}</strong></div>
            <div><span>Unallocated</span><strong>{site ? number(Math.max(0, site.area - usedArea)) + " m²" : "—"}</strong></div>
            <div><span>Placed elements</span><strong>{number(elementCount)}</strong></div>
          </div>
        </section>

        <aside className="garden-sidebar garden-inspector" aria-label="Design and estimate">
          <div className="garden-tabs" aria-label="Inspector views">
            <button type="button" aria-pressed={tab === "edit"} onClick={() => setTab("edit")}>Properties</button>
            <button type="button" aria-pressed={tab === "estimate"} onClick={() => setTab("estimate")}>Estimate</button>
          </div>
          {tab === "estimate" ? <CostPanel costs={costs} allowance={project.allowance}
            onRate={(key, rate) => setProject((current) => ({ ...current, rates: { ...current.rates, [key]: rate } }))}
            onAllowance={(allowance) => setProject((current) => ({ ...current, allowance }))} /> :
            <div className="garden-property-panel">
              {selected ? <>
                <div className="garden-section-heading garden-inspector-title">
                  <div><span>{zoneTypes[selected.zone.type].label}</span><h2>{selected.zone.name || zoneTypes[selected.zone.type].label}</h2></div>
                  <span className="garden-swatch" style={{ background: zoneTypes[selected.zone.type].colour }} aria-hidden="true" />
                </div>
                <fieldset disabled={!!drawing}>
                  <ZoneControls key={selected.zone.id} zone={selected.zone} onChange={(update) => updateZone(selected.zone.id, update)} />
                  {selected.capped && <p className="garden-hint">Placement capped at 750 elements in this zone. Increase spacing to cover the whole zone.</p>}
                  <details className="garden-size-details">
                    <summary>Dimensions &amp; position</summary>
                    <DimensionsForm key={JSON.stringify(selected.zone.outline)} outline={selected.zone.outline}
                      onApply={(outline) => applyZone(outline, { kind: "edit", id: selected.zone.id })} />
                  </details>
                  <div className="garden-inline-actions">
                    <button type="button" className="garden-button"
                      onClick={() => startDrawing({ kind: "edit", id: selected.zone.id })}>Redraw</button>
                    <button type="button" className="garden-text-button garden-remove" onClick={() => {
                      setProject({ ...project, zones: project.zones.filter((zone) => zone.id !== selected.zone.id) });
                      select(null);
                    }}>Remove zone</button>
                  </div>
                </fieldset>
              </> : <>
                <div className="garden-section-heading garden-inspector-title"><div><span>Site setup</span><h2>Site boundary</h2></div></div>
                {site && <p className="garden-hint">{number(site.width)} × {number(site.depth)} m overall</p>}
                <fieldset disabled={!!drawing}>
                  <button className="garden-button garden-primary" type="button"
                    onClick={() => startDrawing({ kind: "site" })}>{site ? "Redraw boundary" : "Draw boundary"}</button>
                  <details className="garden-size-details" open={!site || undefined}>
                    <summary>Set rectangular boundary</summary>
                    <DimensionsForm key={JSON.stringify(project.site)} outline={project.site} rectangular onApply={applySite} />
                  </details>
                </fieldset>
              </>}
              <button type="button" className="garden-summary" onClick={() => setTab("estimate")}>
                <span><small>Indicative estimate</small><strong>{money(costs.total)}</strong></span>
                <span aria-hidden="true">↗</span>
              </button>
            </div>}
        </aside>
      </div>}
    </main>
  );
}
