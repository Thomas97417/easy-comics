import type { Cut } from "./panel-shapes";
import { clamp } from "./geometry";

type Point = Cut["from"];
type Size = { width: number; height: number };
export type CutLine = Pick<Cut, "from" | "to"> & { fromStop?: number; toStop?: number };

// Directions and angles are measured in pixels. The two axes of a panel
// generally have different scales in the editor's [0, 1] coordinates.
export function direction({ from, to }: CutLine, { width, height }: Size) {
  return { x: (to.x - from.x) * width, y: (to.y - from.y) * height };
}

export function normal({ x, y }: Point) {
  return { x: -y, y: x };
}

function edgeDistance(origin: number, delta: number) {
  if (!delta) return Infinity;
  return ((delta > 0 ? 1 : 0) - origin) / delta;
}

export function along(origin: Point, delta: Point, limit = Infinity) {
  const t = Math.min(limit, edgeDistance(origin.x, delta.x), edgeDistance(origin.y, delta.y));
  if (!Number.isFinite(t)) return origin;
  return {
    x: clamp(origin.x + delta.x * t, 0, 1),
    y: clamp(origin.y + delta.y * t, 0, 1),
  };
}

export function through(origin: Point, delta: Point): CutLine {
  return { from: along(origin, { x: -delta.x, y: -delta.y }), to: along(origin, delta) };
}

export function extendCut(line: CutLine) {
  const span = through(line.from, { x: line.to.x - line.from.x, y: line.to.y - line.from.y });
  return {
    from: line.fromStop === undefined ? span.from : line.from,
    to: line.toStop === undefined ? span.to : line.to,
  };
}

export function relatedDirection(line: CutLine, size: Size, perpendicular: boolean) {
  const vector = direction(line, size);
  const { x, y } = perpendicular ? normal(vector) : vector;
  return { x: x / size.width, y: y / size.height };
}
