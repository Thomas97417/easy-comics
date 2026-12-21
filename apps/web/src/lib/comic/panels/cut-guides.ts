import { clamp, type Point } from "../geometry";
import { snapDistanceInPixels } from "../smart-guides/targets";
import { along, direction, normal, relatedDirection, through, type CutLine } from "@my-better-t-app/backend/panel-lines";

export { extendCut, type CutLine } from "@my-better-t-app/backend/panel-lines";

type Size = { width: number; height: number };
export type CutGuide = { label: string; reference?: number };

export function snapCutEnd(origin: Point, point: Point, size: Size, lines: CutLine[], active: number) {
  const delta = direction({ from: origin, to: point }, size);
  const length = Math.hypot(delta.x, delta.y);
  // A short stroke should still be close in angle (within 5°).
  let best = Math.min(snapDistanceInPixels, length * Math.sin(Math.PI / 36));
  let snapped = point;
  let guide: CutGuide | undefined;

  function consider(vector: Point, candidate: CutGuide) {
    const norm = Math.hypot(vector.x, vector.y);
    if (!norm) return;
    const distance = Math.abs(delta.x * vector.y - delta.y * vector.x) / norm;
    if (distance >= best) return;
    best = distance;
    const t = (delta.x * vector.x + delta.y * vector.y) / (norm * norm);
    snapped = along(origin, { x: vector.x * t / size.width, y: vector.y * t / size.height }, 1);
    guide = candidate;
  }

  lines.forEach((line, reference) => {
    if (reference === active) return;
    const vector = direction(line, size);
    consider(vector, { label: `Parallèle à la coupe ${reference + 1}`, reference });
    consider(normal(vector), { label: `Perpendiculaire à la coupe ${reference + 1}`, reference });
  });
  consider({ x: 1, y: 0 }, { label: "Horizontale" });
  consider({ x: 0, y: 1 }, { label: "Verticale" });
  consider({ x: 1, y: 1 }, { label: "45°" });
  consider({ x: 1, y: -1 }, { label: "45°" });
  return { point: snapped, guide };
}

// Move the whole line without changing its angle. Snapping is relative to the
// preview's screen size, independent of the exported panel resolution.
export function moveCut(line: CutLine, start: Point, point: Point, size: Size, guides: boolean) {
  const dx = line.to.x - line.from.x, dy = line.to.y - line.from.y;
  // Keep the grab offset even when the pointer starts near the end of a diagonal.
  const vector = direction(line, size);
  const grab = direction({ from: line.from, to: start }, size);
  const t = (vector.x * grab.x + vector.y * grab.y) / (vector.x ** 2 + vector.y ** 2 || 1);
  const center = {
    x: clamp(line.from.x + t * dx + point.x - start.x, 0, 1),
    y: clamp(line.from.y + t * dy + point.y - start.y, 0, 1),
  };
  let guide: CutGuide | undefined;
  if (guides && (!dx || !dy)) {
    const axis = dx ? "y" : "x";
    const span = dx ? size.height : size.width;
    for (const target of [0.5, 1 / 3, 2 / 3]) {
      if (Math.abs(center[axis] - target) * span > snapDistanceInPixels) continue;
      center[axis] = target;
      guide = { label: target === 0.5 ? "Milieu" : target < 0.5 ? "Premier tiers" : "Deuxième tiers" };
      break;
    }
  }
  return { line: through(center, { x: dx, y: dy }), guide };
}

// Bisect the widest available piece along the chosen normal.
export function relatedCut(line: CutLine, size: Size, parts: Point[][], perpendicular: boolean) {
  const delta = relatedDirection(line, size, perpendicular);
  const projection = (p: Point) => p.y * delta.x - p.x * delta.y;
  let widest = -1;
  let center = { x: 0.5, y: 0.5 };
  for (const part of parts) {
    const values = part.map(projection);
    const min = Math.min(...values), max = Math.max(...values);
    if (max - min <= widest) continue;
    widest = max - min;
    const a = part[values.indexOf(min)], b = part[values.indexOf(max)];
    center = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }
  return through(center, delta);
}
