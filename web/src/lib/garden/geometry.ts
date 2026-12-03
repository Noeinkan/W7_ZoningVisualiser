export type Point = { x: number; y: number };
export type Polygon = readonly Point[];

const EPSILON = 1e-7;
export const MAX_SPAN = 200;
export const MAX_POINTS = 100;

const cross = (a: Point, b: Point, c: Point) =>
  (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const equal = (a: Point, b: Point) => distance(a, b) < EPSILON;

function edges(polygon: Polygon) {
  return polygon.map((point, index) => [point, polygon[(index + 1) % polygon.length]] as const);
}

function onEdge(point: Point, a: Point, b: Point) {
  return Math.abs(cross(a, b, point)) < EPSILON &&
    point.x >= Math.min(a.x, b.x) - EPSILON && point.x <= Math.max(a.x, b.x) + EPSILON &&
    point.y >= Math.min(a.y, b.y) - EPSILON && point.y <= Math.max(a.y, b.y) + EPSILON;
}

function properCross(a: Point, b: Point, c: Point, d: Point) {
  const opposite = (first: number, second: number) =>
    (first > EPSILON && second < -EPSILON) || (first < -EPSILON && second > EPSILON);
  return opposite(cross(a, b, c), cross(a, b, d)) && opposite(cross(c, d, a), cross(c, d, b));
}

function signedArea(polygon: Polygon) {
  return edges(polygon).reduce((sum, [a, b]) => sum + a.x * b.y - b.x * a.y, 0) / 2;
}

export function bounds(polygon: Polygon) {
  const x = polygon.map((point) => point.x);
  const y = polygon.map((point) => point.y);
  const minX = Math.min(...x);
  const minY = Math.min(...y);
  return { minX, minY, width: Math.max(...x) - minX, depth: Math.max(...y) - minY };
}

export function measure(polygon: Polygon) {
  return {
    ...bounds(polygon),
    area: Math.abs(signedArea(polygon)),
    perimeter: edges(polygon).reduce((sum, [a, b]) => sum + distance(a, b), 0),
  };
}

export function rectangle(x: number, y: number, width: number, depth: number): Polygon {
  return [{ x, y }, { x: x + width, y }, { x: x + width, y: y + depth }, { x, y: y + depth }];
}

export function validatePolygon(polygon: Polygon): string | undefined {
  if (polygon.length < 3) return "Add at least three corners.";
  if (polygon.length > MAX_POINTS) return "Use up to 100 corners per shape.";
  if (polygon.some(({ x, y }) => !Number.isFinite(x) || !Number.isFinite(y) ||
    Math.abs(x) > 10000 || Math.abs(y) > 10000)) return "Enter valid coordinates within 10,000 m of the origin.";
  const { width, depth } = bounds(polygon);
  if (width > MAX_SPAN || depth > MAX_SPAN) return "Keep each shape within 200 × 200 m.";

  const segments = edges(polygon);
  for (const [index, [a, b]] of segments.entries()) {
    if (equal(a, b)) return "Each corner needs a different position.";
    const next = segments[(index + 1) % segments.length][1];
    if (onEdge(next, a, b) || onEdge(a, b, next)) return "Edges cannot double back.";
    for (let other = index + 2; other < segments.length; other++) {
      if (index === 0 && other === segments.length - 1) continue;
      const [c, d] = segments[other];
      if (properCross(a, b, c, d) || onEdge(a, c, d) || onEdge(b, c, d) ||
        onEdge(c, a, b) || onEdge(d, a, b)) return "The edges cross or touch. Draw a simple outline.";
    }
  }
  if (Math.abs(signedArea(polygon)) < 0.01) return "Draw a shape with at least 0.01 m² of area.";
}

export function locate(point: Point, polygon: Polygon): "edge" | "inside" | "outside" {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[j];
    const b = polygon[i];
    if (onEdge(point, a, b)) return "edge";
    if ((a.y > point.y) !== (b.y > point.y) &&
      point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside ? "inside" : "outside";
}

function parameter(point: Point, a: Point, b: Point) {
  return ((point.x - a.x) * (b.x - a.x) + (point.y - a.y) * (b.y - a.y)) /
    ((b.x - a.x) ** 2 + (b.y - a.y) ** 2);
}

// Boundary vertices can split an edge into several inside and outside intervals.
function edgeSamples(a: Point, b: Point, boundary: Polygon) {
  const cuts = [0, ...boundary.filter((point) => onEdge(point, a, b))
    .map((point) => parameter(point, a, b)), 1].sort((first, second) => first - second);
  return [a, ...cuts.slice(1).map((end, index) => {
    const t = (cuts[index] + end) / 2;
    return { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) };
  })];
}

export function contains(boundary: Polygon, polygon: Polygon) {
  const boundaryEdges = edges(boundary);
  return edges(polygon).every(([a, b]) =>
    !boundaryEdges.some(([c, d]) => properCross(a, b, c, d)) &&
    edgeSamples(a, b, boundary).every((point) => locate(point, boundary) !== "outside"));
}

export function overlaps(first: Polygon, second: Polygon) {
  const firstEdges = edges(first);
  const secondEdges = edges(second);
  const sameWinding = Math.sign(signedArea(first)) === Math.sign(signedArea(second));
  if (firstEdges.some(([a, b]) => secondEdges.some(([c, d]) => {
    if (properCross(a, b, c, d)) return true;
    if (Math.abs(cross(a, b, c)) >= EPSILON || Math.abs(cross(a, b, d)) >= EPSILON) return false;
    const start = parameter(c, a, b);
    const end = parameter(d, a, b);
    const commonLength = Math.min(1, Math.max(start, end)) - Math.max(0, Math.min(start, end));
    return commonLength > EPSILON && (end > start) === sameWinding;
  }))) return true;

  return firstEdges.some(([a, b]) => edgeSamples(a, b, second).some((point) => locate(point, second) === "inside")) ||
    secondEdges.some(([a, b]) => edgeSamples(a, b, first).some((point) => locate(point, first) === "inside"));
}

export function clearance(point: Point, polygon: Polygon) {
  return Math.min(...edges(polygon).map(([a, b]) => {
    const t = Math.max(0, Math.min(1, parameter(point, a, b)));
    return distance(point, { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });
  }));
}
