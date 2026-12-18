import type { Point } from "../geometry";
import type { BubbleTailShape } from "./style";
import { tailCoordinates, tailPoint, type BubbleTailBase } from "./tail-base";

export function traceAttachedTail(path: Path2D, { outline, start, end }: BubbleTailBase) {
  // Follow the long arc, leaving the short arc open for the two tail edges.
  path.moveTo(end.x, end.y);
  for (let step = 1; step <= outline.length; step++) {
    const segment = (end.segment + step) % outline.length;
    path.lineTo(outline[segment].x, outline[segment].y);
    if (segment === start.segment) break;
  }
  path.lineTo(start.x, start.y);
}

export function traceTailEdges(
  path: Pick<Path2D, "lineTo" | "quadraticCurveTo">,
  base: BubbleTailBase,
  tip: Point,
  shape: BubbleTailShape,
) {
  const { start, end } = base;
  const { along, outward } = tailCoordinates(base, tip);
  const half = Math.hypot(start.x - end.x, start.y - end.y) / 2;
  if (shape === "curved") {
    const bend = along * 0.24 + half * 0.16;
    const a = tailPoint(base, bend + half * 0.6, outward * 0.65);
    const b = tailPoint(base, bend - half * 0.6, outward * 0.65);
    path.quadraticCurveTo(a.x, a.y, tip.x, tip.y);
    path.quadraticCurveTo(b.x, b.y, end.x, end.y);
  } else if (shape === "lightning") {
    const direction = along < -1e-6 ? -1 : 1;
    const first = along * 0.7;
    const second = along * 0.35 - direction * half * 0.52;
    const line = (x: number, y: number) => {
      const point = tailPoint(base, x, y);
      path.lineTo(point.x, point.y);
    };
    line(first + half * 0.63, outward * 0.32);
    line(second + half * 0.44, outward * 0.57);
    path.lineTo(tip.x, tip.y);
    line(second - half * 0.44, outward * 0.57);
    line(first - half * 0.63, outward * 0.32);
    path.lineTo(end.x, end.y);
  } else {
    path.lineTo(tip.x, tip.y);
    path.lineTo(end.x, end.y);
  }
}

export function traceThoughtDots(path: Path2D, { center, width }: BubbleTailBase, tip: Point) {
  const distance = Math.hypot(tip.x - center.x, tip.y - center.y);
  if (!distance) return;
  const largest = Math.min(width / 2.9, distance * 0.13);
  for (const [index, progress] of [0.26, 0.57, 0.85].entries()) {
    const radius = largest * (1 - index * 0.24);
    const fraction = index === 2 ? 1 - radius / distance : progress;
    const x = center.x + (tip.x - center.x) * fraction;
    const y = center.y + (tip.y - center.y) * fraction;
    path.moveTo(x + radius, y);
    path.arc(x, y, radius, 0, Math.PI * 2);
    path.closePath();
  }
}
