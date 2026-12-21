type Point = { x: number; y: number };
type Outline = { width: number; height: number; polygon?: Point[] };

// Points are fractions of the frame, so resizing and webtoon adaptation preserve the silhouette.
export const rectangle = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];
export const shapes = [
  { id: "rectangle" as const, name: "Rectangle", points: rectangle },
  {
    id: "oblique" as const,
    name: "Oblique",
    points: [{ x: 0.2, y: 0 }, rectangle[1], { x: 0.8, y: 1 }, rectangle[3]],
  },
  {
    id: "trapezoid" as const,
    name: "Trapèze",
    points: [{ x: 0.16, y: 0 }, { x: 0.84, y: 0 }, rectangle[2], rectangle[3]],
  },
  { id: "triangle" as const, name: "Triangle", points: [{ x: 0.5, y: 0 }, rectangle[2], rectangle[3]] },
  {
    id: "diamond" as const,
    name: "Losange",
    points: [
      { x: 0.5, y: 0 },
      { x: 1, y: 0.5 },
      { x: 0.5, y: 1 },
      { x: 0, y: 0.5 },
    ],
  },
  {
    id: "hexagon" as const,
    name: "Hexagone",
    points: [
      { x: 0.2, y: 0 },
      { x: 0.8, y: 0 },
      { x: 1, y: 0.5 },
      { x: 0.8, y: 1 },
      { x: 0.2, y: 1 },
      { x: 0, y: 0.5 },
    ],
  },
];
export type Cut = { from: Point; to: Point; gap: number };
export const cuts = [
  { name: "Verticale", from: { x: 0.5, y: 0 }, to: { x: 0.5, y: 1 } },
  { name: "Horizontale", from: { x: 1, y: 0.5 }, to: { x: 0, y: 0.5 } },
  { name: "Diagonale", from: { x: 0.78, y: 0 }, to: { x: 0.22, y: 1 } },
  { name: "Diagonale inversée", from: { x: 0.22, y: 0 }, to: { x: 0.78, y: 1 } },
];

function cross(a: Point, b: Point, c: Point) {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

export function validPolygon(points: Point[]) {
  const n = points.length;
  let area = 0;
  for (let i = 0; i < n; i++) {
    const a = points[i],
      b = points[(i + 1) % n];
    area += a.x * b.y - a.y * b.x;
    if (Math.hypot(a.x - b.x, a.y - b.y) < 0.001) return false;
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const c = points[j],
        d = points[(j + 1) % n];
      if (
        Math.max(a.x, b.x) < Math.min(c.x, d.x) ||
        Math.min(a.x, b.x) > Math.max(c.x, d.x) ||
        Math.max(a.y, b.y) < Math.min(c.y, d.y) ||
        Math.min(a.y, b.y) > Math.max(c.y, d.y)
      )
        continue;
      if (cross(a, b, c) * cross(a, b, d) <= 0 && cross(c, d, a) * cross(c, d, b) <= 0) return false;
    }
  }
  return Math.abs(area) > 0.015;
}

function clipHalfPlane(points: Point[], distance: (p: Point) => number) {
  const result: Point[] = [];
  const distances = points.map(distance).map((d) => Math.abs(d) < 1e-8 ? 0 : d);
  points.forEach((a, i) => {
    const j = (i + 1) % points.length;
    const b = points[j], u = distances[i], v = distances[j];
    if (u >= 0) result.push(a);
    if (u * v < 0) {
      const t = u / (u - v);
      result.push({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });
    }
  });
  return result;
}

function usable(frame: Outline, part: Point[]) {
  const xs = part.map((p) => p.x), ys = part.map((p) => p.y);
  return (
    validPolygon(part) &&
    (Math.max(...xs) - Math.min(...xs)) * frame.width >= 8 &&
    (Math.max(...ys) - Math.min(...ys)) * frame.height >= 8
  );
}

// Parameter on the infinite line from -> to where it meets the finite edge a -> b.
export function cutIntersection(from: Point, to: Point, a: Point, b: Point) {
  const u = cross(from, to, a), v = cross(from, to, b);
  if (Math.abs(v - u) < 1e-12) return;
  const edgePosition = u / (u - v);
  if (edgePosition < -1e-8 || edgePosition > 1 + 1e-8) return;
  return cross(a, b, from) / (v - u);
}

// A stroke splits only the pieces it travels through. Compare the span of the
// polygon on the cutting line with the open stroke (0, 1), so touching the
// far side of a junction doesn't cut the neighbouring piece, even at zero gap.
function crossesPiece(points: Point[], from: Point, to: Point) {
  let first = Infinity, last = -Infinity;
  for (let i = 0; i < points.length; i++) {
    const t = cutIntersection(from, to, points[i], points[(i + 1) % points.length]);
    if (t === undefined) continue;
    first = Math.min(first, t);
    last = Math.max(last, t);
  }
  return first < last && first < 1 - 1e-8 && last > 1e-8;
}

// Keep all pieces in the original frame so crossing cuts share the same pixel gutter.
export function cutPolygons(frame: Outline, input: Cut | Cut[], splits?: number[][]) {
  let parts = [frame.polygon ?? rectangle];
  for (const { from, to, gap } of Array.isArray(input) ? input : [input]) {
    const length = Math.hypot((from.x - to.x) * frame.width, (from.y - to.y) * frame.height);
    if (length < 1) return [];
    const next: Point[][] = [];
    const divided: number[] = [];
    for (const [index, part] of parts.entries()) {
      if (parts.length > 1 && !crossesPiece(part, from, to)) {
        next.push(part);
        continue;
      }
      const before = next.length;
      for (const side of [1, -1]) {
        const clipped = clipHalfPlane(part, (p) =>
          (side * cross(from, to, p) * frame.width * frame.height) / length - gap / 2,
        );
        if (clipped.length < 3) continue;
        if (!usable(frame, clipped)) return [];
        next.push(clipped);
      }
      if (next.length === before) return [];
      if (next.length === before + 2) divided.push(index);
    }
    // Every line must divide at least one piece. Never silently ignore a duplicate.
    if (next.length <= parts.length) return [];
    splits?.push(divided);
    parts = next;
  }
  return parts.length > 1 ? parts : [];
}

export type PanelShape = (typeof shapes)[number]["id"];

export function shapePoints(shape?: PanelShape, polygon?: Point[]) {
  if (!shape) return polygon;
  return shape === "rectangle" ? undefined : shapes.find((preset) => preset.id === shape)!.points;
}

export function cropOutline(frame: Outline, points: Point[]) {
  const xs = points.map((p) => p.x),
    ys = points.map((p) => p.y);
  const left = Math.min(...xs),
    top = Math.min(...ys);
  const w = Math.max(...xs) - left,
    h = Math.max(...ys) - top;
  const width = w * frame.width,
    height = h * frame.height;
  const polygon = points.map((p) => ({ x: (p.x - left) / w, y: (p.y - top) / h }));
  return { left, top, w, h, width, height, polygon };
}
