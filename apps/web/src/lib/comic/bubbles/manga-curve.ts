import { validPolygon } from "@my-better-t-app/backend/panel-shapes";
import type { Point } from "../geometry";
import type { BubbleBounds } from "./layout";
import { mangaOutline } from "./manga";
import type { MangaPoint } from "./style";

export const maxMangaPoints = 48;
const samples = 16;
const originalIndices = [0, 20, 40, 60, 80, 100, 110, 120, 130, 140, 150, 160, 180];

export function mangaHandles(box: BubbleBounds, points: MangaPoint[] | undefined, relief: number): MangaPoint[] {
  if (points) return points.map(p => ({ ...p, x: box.x + p.x * box.width, y: box.y + p.y * box.height }));
  const outline = mangaOutline(box, relief);
  return originalIndices.map(i => outline[i]);
}

export function insertionIndex(points: MangaPoint[] | undefined, segment: number) {
  if (points) return Math.floor(segment / samples) + 1;
  const next = originalIndices.findIndex(i => i > segment);
  return next < 0 ? originalIndices.length : next;
}

// Keep short segments from inheriting huge tangents from their neighbours.
function tangent(a: Point, b: MangaPoint, c: Point) {
  if (b.corner) return { x: 0, y: 0 };
  const before = Math.hypot(b.x - a.x, b.y - a.y);
  const after = Math.hypot(c.x - b.x, c.y - b.y);
  const length = Math.min(before, after) * 0.55;
  return {
    x: length * ((b.x - a.x) / before + (c.x - b.x) / after),
    y: length * ((b.y - a.y) / before + (c.y - b.y) / after),
  };
}

// Smooth interpolating cubics. Small pen deviations vanish at every handle
// and depend only on the segment, so the ink stays still across repaints.
function sample(points: MangaPoint[], relief: number, tension: number) {
  const n = points.length;
  const tangents = points.map((b, i) => tangent(points[(i + n - 1) % n], b, points[(i + 1) % n]));
  return points.flatMap((a, i) => {
    const b = points[(i + 1) % n];
    const u = tangents[i], v = tangents[(i + 1) % n];
    const dx = b.x - a.x, dy = b.y - a.y;
    const amplitude = Math.min(0.06, 0.013 / Math.hypot(dx, dy)) * relief / 100;
    return Array.from({ length: samples }, (_, j) => {
      const t = j / samples, s = 1 - t;
      const phase = i * 4.37;
      const ripple = amplitude * Math.sin(Math.PI * t) ** 2 *
        (Math.sin(7 * t + phase) + 0.4 * Math.sin(17 * t - phase));
      const f = t * t * (3 - 2 * t);
      return {
        x: a.x + dx * f + tension * (s * t * (s * u.x - t * v.x) + dy * ripple),
        y: a.y + dy * f + tension * (s * t * (s * u.y - t * v.y) - dx * ripple),
      };
    });
  });
}

// Only rebuild when the points or texture change. Reduce overshoot in
// narrow folds until the smoothed path is simple like its control polygon.
const curves = new WeakMap<MangaPoint[], { relief: number; path: Point[] }>();
export function mangaCurve(box: BubbleBounds, points: MangaPoint[], relief: number) {
  let curve = curves.get(points);
  if (!curve || curve.relief !== relief) {
    let path = sample(points, relief, 1);
    for (const tension of [0.5, 0.2, 0]) {
      if (validPolygon(path.map(p => ({ x: p.x * 1000, y: p.y * 1000 })))) break;
      path = sample(points, relief, tension);
    }
    curve = { relief, path };
    curves.set(points, curve);
  }
  return curve.path.map(p => ({ x: box.x + p.x * box.width, y: box.y + p.y * box.height }));
}
