import { rotate, type Point } from "../geometry";
import type { FrameLayer, ImagePlacement } from "../model";

// Points are fractions of the frame, so resizing and webtoon adaptation preserve the silhouette.
export const rectangle = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];
export const shapes = [
  { name: "Rectangle", points: rectangle },
  { name: "Oblique", points: [{ x: 0.2, y: 0 }, rectangle[1], { x: 0.8, y: 1 }, rectangle[3]] },
  { name: "Trapèze", points: [{ x: 0.16, y: 0 }, { x: 0.84, y: 0 }, rectangle[2], rectangle[3]] },
  { name: "Triangle", points: [{ x: 0.5, y: 0 }, rectangle[2], rectangle[3]] },
  {
    name: "Losange",
    points: [
      { x: 0.5, y: 0 },
      { x: 1, y: 0.5 },
      { x: 0.5, y: 1 },
      { x: 0, y: 0.5 },
    ],
  },
  {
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

export function framePoint(frame: FrameLayer, point: Point) {
  const offset = rotate(
    {
      x: (point.x - 0.5) * frame.width * (frame.flipX ? -1 : 1),
      y: (point.y - 0.5) * frame.height * (frame.flipY ? -1 : 1),
    },
    frame.rotation,
  );
  return { x: frame.x + frame.width / 2 + offset.x, y: frame.y + frame.height / 2 + offset.y };
}

export function panelCenter(frame: FrameLayer) {
  const points = frame.polygon ?? rectangle;
  return framePoint(frame, {
    x: points.reduce((n, p) => n + p.x, 0) / points.length,
    y: points.reduce((n, p) => n + p.y, 0) / points.length,
  });
}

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

// Intersect with each half-plane, leaving half of the requested gutter on either side.
export function cutPolygons(frame: FrameLayer, { from, to, gap }: Cut) {
  const points = frame.polygon ?? rectangle;
  const length = Math.hypot((from.x - to.x) * frame.width, (from.y - to.y) * frame.height);
  if (length < 1) return [];
  const parts = [1, -1].map((side) => {
    const distance = (p: Point) => (side * cross(from, to, p) * frame.width * frame.height) / length - gap / 2;
    const result: Point[] = [];
    points.forEach((a, i) => {
      const b = points[(i + 1) % points.length];
      const u = distance(a),
        v = distance(b);
      if (u >= 0) result.push(a);
      if (u * v < 0) {
        const t = u / (u - v);
        result.push({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });
      }
    });
    return result;
  });
  const usable = (part: Point[]) => {
    const xs = part.map((p) => p.x),
      ys = part.map((p) => p.y);
    return (
      validPolygon(part) &&
      (Math.max(...xs) - Math.min(...xs)) * frame.width >= 8 &&
      (Math.max(...ys) - Math.min(...ys)) * frame.height >= 8
    );
  };
  return parts.every(usable) ? parts : [];
}

export function cropFrame(frame: FrameLayer, points: Point[], placement?: ImagePlacement): FrameLayer {
  const xs = points.map((p) => p.x),
    ys = points.map((p) => p.y);
  const left = Math.min(...xs),
    top = Math.min(...ys);
  const w = Math.max(...xs) - left,
    h = Math.max(...ys) - top;
  const center = framePoint(frame, { x: left + w / 2, y: top + h / 2 });
  const width = w * frame.width,
    height = h * frame.height;
  const polygon = points.map((p) => ({ x: (p.x - left) / w, y: (p.y - top) / h }));
  const cropped = {
    ...frame,
    width,
    height,
    x: center.x - width / 2,
    y: center.y - height / 2,
    radius: 0,
    polygon:
      polygon.length === 4 && polygon.every((p) => [0, 1].includes(p.x) && [0, 1].includes(p.y))
        ? undefined
        : polygon,
  };
  if (cropped.kind === "image" && placement) {
    cropped.imagePlacement = {
      ...placement,
      x: placement.x - left * frame.width,
      y: placement.y - top * frame.height,
    };
  }
  return cropped;
}
