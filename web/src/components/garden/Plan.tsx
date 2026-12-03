"use client";

import { useId, useState } from "react";
import type { KeyboardEvent, MouseEvent } from "react";
import { bounds, locate } from "@/lib/garden/geometry";
import type { Point, Polygon } from "@/lib/garden/geometry";
import { zoneTypes } from "@/lib/garden/model";
import type { QuantifiedZone } from "@/lib/garden/quantities";

const points = (polygon: Polygon) => polygon.map(({ x, y }) => x + "," + y).join(" ");
const snap = (value: number) => Math.round(value * 2) / 2;

function findLabel(outline: Polygon) {
  const { minX, minY, width, depth } = bounds(outline);
  const centre = { x: minX + width / 2, y: minY + depth / 2 };
  return width >= 5 && depth >= 3 && locate(centre, outline) === "inside" ? centre : null;
}

export function Plan({ site, zones, active, drawing, draft, zoom, onPoint, onSelect }: {
  site: Polygon | null;
  zones: QuantifiedZone[];
  active: string | null;
  drawing: boolean;
  draft: Polygon;
  zoom: number;
  onPoint: (point: Point) => void;
  onSelect: (id: string) => void;
}) {
  const prefix = useId();
  const [pointer, setPointer] = useState<Point>();
  const [cursor, setCursor] = useState<Point>();
  const [keyboard, setKeyboard] = useState(false);
  const { minX, minY, width, depth } = site ? bounds(site) : { minX: 0, minY: 0, width: 36, depth: 24 };
  const cx = minX + width / 2;
  const cy = minY + depth / 2;
  const viewWidth = Math.max(width * 1.28, depth * 1.65, 12) / zoom;
  const viewDepth = viewWidth * 0.72;
  const minViewX = cx - viewWidth / 2;
  const minViewY = cy - viewDepth / 2;
  const symbolScale = Math.min(4, Math.max(0.35, Math.max(width, depth) / 36));
  const labelScale = viewWidth / 47;
  const gridStep = viewWidth < 100 ? 1 : 5;
  const scaleBar = viewWidth < 25 ? 2 : viewWidth < 90 ? 5 : viewWidth < 180 ? 10 : 25;
  const keyboardPoint = cursor ?? { x: snap(cx), y: snap(cy) };
  const preview = keyboard ? keyboardPoint : pointer;
  const position = (event: MouseEvent<SVGSVGElement>) => {
    const matrix = event.currentTarget.getScreenCTM();
    if (!matrix) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    if (point.x >= minViewX && point.x <= minViewX + viewWidth &&
      point.y >= minViewY && point.y <= minViewY + viewDepth) {
      return { x: snap(point.x), y: snap(point.y) };
    }
  };

  function handleKey(event: KeyboardEvent<SVGSVGElement>) {
    if (!drawing) return;
    const step = event.shiftKey ? 2 : 0.5;
    const offset: Record<string, Point> = {
      ArrowLeft: { x: -step, y: 0 }, ArrowRight: { x: step, y: 0 },
      ArrowUp: { x: 0, y: -step }, ArrowDown: { x: 0, y: step },
    };
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      setKeyboard(true);
      onPoint(keyboardPoint);
    } else if (offset[event.key]) {
      event.preventDefault();
      const { x, y } = offset[event.key];
      setKeyboard(true);
      setCursor({
        x: Math.max(minViewX, Math.min(minViewX + viewWidth, keyboardPoint.x + x)),
        y: Math.max(minViewY, Math.min(minViewY + viewDepth, keyboardPoint.y + y)),
      });
    }
  }

  return (
    <div className="garden-plan-frame">
      <svg className={"garden-plan" + (drawing ? " garden-plan-drawing" : "")}
        viewBox={`${minViewX} ${minViewY} ${viewWidth} ${viewDepth}`}
        aria-label={drawing ? "Site plan drawing. Arrow keys move the cursor. Enter adds a corner." : "Site plan"}
        aria-describedby={drawing ? "garden-drawing-help" : undefined}
        role={drawing ? "group" : "img"} tabIndex={drawing ? 0 : undefined}
        onClick={(event) => {
          if (!drawing) return;
          const point = position(event);
          if (point) onPoint(point);
        }}
        onMouseMove={(event) => {
          if (drawing) {
            setKeyboard(false);
            setPointer(position(event));
          }
        }}
        onMouseLeave={() => setPointer(undefined)}
        onKeyDown={handleKey}>
        <defs>
          <pattern id={prefix + "grid"} width={gridStep} height={gridStep} patternUnits="userSpaceOnUse">
            <path d={`M ${gridStep} 0 H 0 V ${gridStep}`} fill="none" stroke="#b4c2ad" strokeWidth=".045" />
          </pattern>
          <pattern id={prefix + "major"} width={gridStep * 5} height={gridStep * 5} patternUnits="userSpaceOnUse">
            <rect width={gridStep * 5} height={gridStep * 5} fill={`url(#${prefix}grid)`} />
            <path d={`M ${gridStep * 5} 0 H 0 V ${gridStep * 5}`} fill="none" stroke="#a5b6a0" strokeWidth=".09" />
          </pattern>
          <pattern id={prefix + "planting"} width="1.55" height="1.55" patternUnits="userSpaceOnUse">
            <circle cx=".32" cy=".38" r=".085" fill="#346449" opacity=".32" />
            <circle cx="1.15" cy="1.03" r=".055" fill="#346449" opacity=".35" />
          </pattern>
          <pattern id={prefix + "lawn"} width="1.2" height="1.2" patternUnits="userSpaceOnUse" patternTransform="rotate(34)">
            <rect width=".6" height="1.2" fill="#f6ffea" opacity=".18" />
          </pattern>
          <pattern id={prefix + "patio"} width="1.8" height="1.3" patternUnits="userSpaceOnUse">
            <path d="M0 0 H1.8 M0 .65 H1.8 M.9 0 V.65 M0 .65 V1.3"
              fill="none" stroke="#775d47" strokeWidth=".035" opacity=".53" />
          </pattern>
          <pattern id={prefix + "path"} width="1" height="1" patternUnits="userSpaceOnUse">
            <circle cx=".25" cy=".22" r=".05" fill="#806740" opacity=".45" />
            <circle cx=".7" cy=".7" r=".075" fill="#806740" opacity=".39" />
          </pattern>
          <pattern id={prefix + "recreation"} width="1.4" height="1.4" patternUnits="userSpaceOnUse">
            <path d="M.55 .7 h.3 M.7 .55 v.3" stroke="#795781" strokeWidth=".045" opacity=".55" />
          </pattern>
          <pattern id={prefix + "retained"} width="1" height="1" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <path d="M0 0 V1" stroke="#68746c" strokeWidth=".14" opacity=".48" />
          </pattern>
        </defs>
        <rect x={minViewX} y={minViewY} width={viewWidth} height={viewDepth} fill={`url(#${prefix}major)`} />
        {site && <polygon points={points(site)} fill="#fcfbf1" stroke="none" />}
        {zones.map(({ zone, elements }) => {
          const style = zoneTypes[zone.type];
          const label = findLabel(zone.outline);
          const texture = zone.material === "meadow" ? "planting" :
            zone.material === "gravel" ? "path" :
            zone.material === "slabs" || zone.material === "stone" ? "patio" : zone.type;
          return (
            <g key={zone.id} onClick={drawing ? undefined : () => onSelect(zone.id)}
              className={drawing ? undefined : "garden-zone-shape"}>
              <polygon points={points(zone.outline)} fill={style.colour} stroke={style.ink}
                strokeOpacity=".58" strokeWidth="1" vectorEffect="non-scaling-stroke" />
              <polygon points={points(zone.outline)} fill={`url(#${prefix}${texture})`} />
              <g pointerEvents="none">
                {elements.map(({ point, kind }, index) => (
                  <g key={index} transform={`translate(${point.x} ${point.y}) scale(${Math.min(symbolScale, zone.spacing / 3)})`}>
                    {kind === "tree" && <>
                      <circle r=".86" cx=".1" cy=".11" fill="#2d5536" opacity=".23" />
                      <circle r=".79" fill="#54845a" stroke="#285238" strokeWidth=".07" />
                      <path d="M-.63 .12 Q-.3 -.55 .34 -.56 M-.43 .36 Q.14 -.39 .62 -.12 M.03 .56 Q.18 .05 .5 .17"
                        fill="none" stroke="#b8d09b" strokeWidth=".045" opacity=".8" />
                      <circle r=".1" fill="#e1e8b9" />
                    </>}
                    {kind === "shrub" && <>
                      <circle r=".32" fill="#789661" stroke="#416446" strokeWidth=".06" />
                      <circle r=".11" cx="-.09" cy="-.06" fill="#cedba5" />
                    </>}
                    {kind === "bench" && <rect x="-.51" y="-.25" width="1.02" height=".5" rx=".09"
                      fill="#765944" stroke="#faf2db" strokeWidth=".065" />}
                  </g>
                ))}
                {label && <text x={label.x} y={label.y} className="garden-map-label" fill={style.ink}
                  fontSize={Math.min(0.84 * labelScale, bounds(zone.outline).width / Math.max(8, zone.name.length * 0.63))}
                  paintOrder="stroke" stroke={style.colour} strokeWidth={0.25 * labelScale}>
                  {zone.name}
                </text>}
              </g>
            </g>
          );
        })}
        {site && <polygon points={points(site)} fill="none" stroke="#345441" strokeDasharray="6 4"
          strokeWidth="1.6" vectorEffect="non-scaling-stroke" pointerEvents="none" />}
        {zones.filter(({ zone }) => zone.id === active).map(({ zone }) =>
          <polygon key={zone.id} points={points(zone.outline)} fill="none" stroke="#315744"
            strokeWidth="2.2" vectorEffect="non-scaling-stroke" pointerEvents="none" />)}
        {drawing && <g pointerEvents="none">
          {draft.length > 0 && <polyline points={points(preview ? [...draft, preview] : draft)}
            fill="#f4e4a8" fillOpacity=".3" stroke="#9b6227" strokeWidth="1.8" vectorEffect="non-scaling-stroke" />}
          {draft.map((point, index) => <circle key={index} cx={point.x} cy={point.y}
            r={0.20 * labelScale} fill="#9b6227" stroke="white" strokeWidth=".06" />)}
          {preview && <path d={`M${preview.x - 0.3 * labelScale} ${preview.y} h${0.6 * labelScale} M${preview.x} ${preview.y - 0.3 * labelScale} v${0.6 * labelScale}`}
            stroke="#9b6227" vectorEffect="non-scaling-stroke" />}
        </g>}
        <g fill="#365143" stroke="#365143" pointerEvents="none">
          <g transform={`translate(${minViewX + 2.25 * labelScale} ${minViewY + viewDepth - 2.0 * labelScale})`}>
            <path d={`M0 -.23 V.23 M0 0 H${scaleBar} M${scaleBar} -.23 V.23`} fill="none"
              strokeWidth="1.4" vectorEffect="non-scaling-stroke" />
            <text x={scaleBar / 2} y={-0.42 * labelScale} textAnchor="middle" stroke="none" fontSize={0.62 * labelScale}>{scaleBar} m</text>
          </g>
        </g>
      </svg>
    </div>
  );
}
