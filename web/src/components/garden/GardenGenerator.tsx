"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { measure } from "@/lib/garden/geometry";
import { generate } from "@/lib/garden/generate";
import { generateLayout, layoutSettings, presets } from "@/lib/garden/layout";
import type { ConceptStyle, LayoutSettings } from "@/lib/garden/layout";
import { estimate } from "@/lib/garden/costs";
import { quantities } from "@/lib/garden/quantities";
import type { Project } from "@/lib/garden/project";
import { createZone } from "@/lib/garden/model";
import type { Zone } from "@/lib/garden/model";
import { money, number } from "./controls";
import { Plan } from "./Plan";

const IsometricGarden = dynamic(() => import("./IsometricGarden").then((module) => module.IsometricGarden), {
  ssr: false,
  loading: () => <div className="garden-canvas-message" role="status">Opening 3D preview…</div>,
});
const styles = Object.keys(presets) as ConceptStyle[];
const none = [] as const;

export function GardenGenerator({ project, onApply }: {
  project: Project;
  onApply: (zones: Zone[], settings: LayoutSettings) => void;
}) {
  const [settings, setSettings] = useState(() => project.layout ?? layoutSettings("modern"));
  const [view, setView] = useState<"3d" | "2d">("3d");
  const site = project.site;
  const retained = useMemo(() => project.zones.filter(({ type }) => type === "retained"), [project.zones]);
  const exclusions = useMemo(() => [...(project.exclusions ?? none), ...retained.map(({ outline }) => outline)],
    [project.exclusions, retained]);
  const zones = useMemo(() => site ? generateLayout(site, exclusions, settings) : [],
    [site, exclusions, settings]);
  const canApply = zones.length > 0 && zones.length + retained.length <= 60;
  const scene = useMemo(() => zones.map((zone) => ({ zone, ...generate(zone) })), [zones]);
  const total = estimate(quantities(scene), project.rates, project.allowance).total;
  const area = zones.reduce((sum, { outline }) => sum + measure(outline).area, 0);
  const plants = scene.reduce((sum, { elements }) => sum + elements.filter(({ kind }) => kind !== "bench").length, 0);

  if (!site) return null;
  return (
    <section className="garden-generator" aria-label="Live garden generator">
      <div className="garden-generator-viewport">
        <div className="garden-preview-heading">
          <div><h2>Live preview</h2><p>{number(measure(site).area)} m² site</p></div>
          <div className="garden-view-switch" aria-label="Preview angle">
            <button type="button" aria-pressed={view === "3d"} onClick={() => setView("3d")}>Isometric</button>
            <button type="button" aria-pressed={view === "2d"} onClick={() => setView("2d")}>Plan</button>
          </div>
        </div>
        {view === "3d" ? <IsometricGarden site={site} zones={scene} exclusions={exclusions} onFallback={() => setView("2d")} /> :
          <div className="garden-generator-plan">
            <Plan site={site} zones={[...scene, ...exclusions.map((outline, index) => ({
              zone: { ...createZone("excluded-" + index, "retained", outline), name: "Existing" },
              elements: none,
            }))]} active={null} drawing={false} draft={none} zoom={1} onPoint={() => {}} onSelect={() => {}} />
          </div>}
        <dl className="garden-preview-totals" aria-live="polite">
          <div><dt>Designed area</dt><dd>{number(area)} m²</dd></div>
          <div><dt>Proposed plants</dt><dd>{number(plants)}</dd></div>
          <div><dt>Indicative cost</dt><dd>{money(total)}</dd></div>
        </dl>
      </div>
      <aside className="garden-recipe">
        <h2>Garden layout</h2>
        <fieldset className="garden-presets">
          <legend>Preset</legend>
          {styles.map((style) => <button type="button" key={style} aria-pressed={settings.style === style}
            onClick={() => setSettings((current) => ({ ...layoutSettings(style), variant: current.variant }))}>
            {presets[style].label}
          </button>)}
        </fieldset>
        <label className="garden-live-slider">
          <span>Planting density <output>{settings.planting}%</output></span>
          <input type="range" min="0" max="100" value={settings.planting}
            onChange={(event) => setSettings({ ...settings, planting: event.target.valueAsNumber })} />
        </label>
        <label className="garden-live-slider">
          <span>Path width <output>{number(settings.pathWidth)} m</output></span>
          <input type="range" min="0.6" max="2.6" step="0.1" value={settings.pathWidth}
            onChange={(event) => setSettings({ ...settings, pathWidth: event.target.valueAsNumber })} />
        </label>
        {exclusions.length > 0 && <p className="garden-hint">{exclusions.length} retained or excluded {exclusions.length === 1 ? "area" : "areas"}</p>}
        {!zones.length && <p role="status" className="garden-hint">No layout fits the available area. Adjust the site boundary or try another layout.</p>}
        {zones.length > 0 && !canApply && <p role="status" className="garden-hint">This layout exceeds the editor’s 60-zone limit. Try another layout.</p>}
        <div className="garden-recipe-actions">
          <button type="button" className="garden-button"
            onClick={() => setSettings({ ...settings, variant: settings.variant + 1 })}>Try another layout</button>
          <button type="button" className="garden-button garden-primary" disabled={!canApply}
            onClick={() => onApply([...retained, ...zones], settings)}>Apply layout</button>
        </div>
      </aside>
    </section>
  );
}
