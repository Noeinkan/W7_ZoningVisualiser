"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { bounds, MAX_SPAN, rectangle } from "@/lib/garden/geometry";
import type { Polygon } from "@/lib/garden/geometry";
import { canGenerate, materials, zoneTypes } from "@/lib/garden/model";
import type { Material, Pattern, Zone } from "@/lib/garden/model";

export const number = (value: number) => new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 }).format(value);
export const money = (value: number, precise = false) =>
  new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", maximumFractionDigits: precise ? 2 : 0 }).format(value);

export function NumericInput({ label, value, min, max, step, onChange }: {
  label: string; value: number; min: number; max: number; step: number; onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return <input type="number" aria-label={label} value={draft ?? value} min={min} max={max} step={step}
    onBlur={() => setDraft(null)}
    onChange={(event) => {
      const input = event.currentTarget;
      setDraft(input.value);
      if (Number.isFinite(input.valueAsNumber) && input.valueAsNumber >= min && input.valueAsNumber <= max) {
        onChange(input.valueAsNumber);
      }
    }} />;
}

export function DimensionsForm({ outline, rectangular, onApply }: {
  outline: Polygon | null; rectangular?: boolean; onApply: (outline: Polygon) => void;
}) {
  const box = outline ? bounds(outline) : { minX: 0, minY: 0, width: 18, depth: 12 };
  const formatted = (value: number) => Number(value.toFixed(3));
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const x = Number(data.get("x"));
    const y = Number(data.get("y"));
    const width = Number(data.get("width"));
    const depth = Number(data.get("depth"));
    if (!outline || rectangular) onApply(rectangle(x, y, width, depth));
    else onApply(outline.map((point) => ({
      x: x + (point.x - box.minX) * width / box.width,
      y: y + (point.y - box.minY) * depth / box.depth,
    })));
  }
  return (
    <form className="garden-dimensions" onSubmit={submit}>
      <div className="garden-field-pair">
        <label>Width (m)<input name="width" type="number" min=".05" max={MAX_SPAN} step="any" required defaultValue={formatted(box.width)} /></label>
        <label>Depth (m)<input name="depth" type="number" min=".05" max={MAX_SPAN} step="any" required defaultValue={formatted(box.depth)} /></label>
        <label>Left X (m)<input name="x" type="number" min="-9800" max="9800" step="any" required defaultValue={formatted(box.minX)} /></label>
        <label>Top Y (m)<input name="y" type="number" min="-9800" max="9800" step="any" required defaultValue={formatted(box.minY)} /></label>
      </div>
      <button className="garden-button" type="submit">Apply dimensions</button>
    </form>
  );
}

export function ZoneControls({ zone, onChange }: { zone: Zone; onChange: (update: Partial<Zone>) => void }) {
  const options: readonly Material[] = zoneTypes[zone.type].materials;
  return <>
    <label className="garden-field">Zone name
      <input value={zone.name} maxLength={36} onChange={(event) => onChange({ name: event.target.value })}
        onBlur={() => { if (!zone.name.trim()) onChange({ name: zoneTypes[zone.type].label }); }} />
    </label>
    {options.length > 0 && <label className="garden-field">Surface material
      <select value={zone.material ?? ""} onChange={(event) => onChange({ material: event.target.value as Material })}>
        {options.map((material) => <option key={material} value={material}>{materials[material].label}</option>)}
      </select>
    </label>}
    {canGenerate(zone.type) && <>
      <label className="garden-field">Placement pattern
        <select value={zone.pattern} onChange={(event) => onChange({ pattern: event.target.value as Pattern })}>
          <option value="natural">Natural</option>
          <option value="ordered">Ordered grid</option>
        </select>
      </label>
      <label className="garden-field">
        <span className="garden-field-caption">{zone.type === "planting" ? "Planting density" : "Bench density"} <strong>{zone.density}%</strong></span>
        <input type="range" min="0" max="100" step="5" value={zone.density}
          onChange={(event) => onChange({ density: event.target.valueAsNumber })} />
      </label>
      <div className="garden-field-pair">
        <label>Min. spacing (m)
          <NumericInput label="Minimum spacing (m)" value={zone.spacing} min={1} max={40} step={0.5}
            onChange={(spacing) => onChange({ spacing })} />
        </label>
        {zone.type === "planting" && <label>Tree mix (%)
          <NumericInput label="Tree mix (%)" value={zone.treeShare} min={0} max={100} step={5}
            onChange={(treeShare) => onChange({ treeShare })} />
        </label>}
      </div>
      <button className="garden-text-button" type="button" onClick={() => onChange({ seed: zone.seed + 1 })}>
        Regenerate placement <span aria-hidden="true">↻</span>
      </button>
    </>}
    {options.length > 0 && <label className="garden-check">
      <input type="checkbox" checked={zone.edging} onChange={(event) => onChange({ edging: event.target.checked })} />
      Include edging to full perimeter
    </label>}
  </>;
}
