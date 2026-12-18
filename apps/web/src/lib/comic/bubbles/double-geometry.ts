import type { Point } from "../geometry";
import type { BubbleBounds } from "./layout";
import type { BubbleStyle } from "./style";

export type Lobes = [BubbleBounds, BubbleBounds];
export type LobeIndex = 0 | 1;

export function doubleLobes(box: BubbleBounds, style: BubbleStyle): Lobes {
  const left = style.firstLobe === "left";
  const [first, second] = style.lobes ?? [
    { x: left ? 0 : 0.42, y: 0, width: 0.58, height: 0.76 },
    { x: left ? 0.42 : 0, y: 0.24, width: 0.58, height: 0.76 },
  ];
  const absolute = (part: BubbleBounds) => ({
    x: box.x + part.x * box.width, y: box.y + part.y * box.height,
    width: part.width * box.width, height: part.height * box.height,
  });
  return [absolute(first), absolute(second)];
}

export function lobeCenter(b: BubbleBounds) {
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

export function lobeRadius(b: BubbleBounds, direction: Point) {
  return 0.5 / Math.hypot(direction.x / b.width, direction.y / b.height);
}

export function lobeDistance(b: BubbleBounds, p: Point) {
  return Math.hypot(2 * (p.x - b.x) / b.width - 1, 2 * (p.y - b.y) / b.height - 1);
}

// Dragging the shared area moves both replies together.
export function lobeAt([first, second]: Lobes, point: Point): LobeIndex | undefined {
  const a = lobeDistance(first, point) <= 1;
  const b = lobeDistance(second, point) <= 1;
  return a === b ? undefined : a ? 0 : 1;
}

// The centre of the frame can be outside one of the ellipses. Use a point
// in their intersection so every ray meets the outer contour exactly once.
export function lobeJunction([first, second]: Lobes) {
  const a = lobeCenter(first);
  const b = lobeCenter(second);
  const delta = { x: b.x - a.x, y: b.y - a.y };
  if (!delta.x && !delta.y) return a;
  const r = lobeRadius(first, delta);
  const t = r / (r + lobeRadius(second, delta));
  return { x: a.x + delta.x * t, y: a.y + delta.y * t };
}

export function lobeOrder([first, second]: Lobes) {
  const a = lobeCenter(first);
  const b = lobeCenter(second);
  const vertical = Math.abs(b.y - a.y) / (first.height + second.height) >
    Math.abs(b.x - a.x) / (first.width + second.width);
  return { vertical, reversed: vertical ? a.y > b.y : a.x > b.x };
}

export function doubleOutline(box: BubbleBounds, style: BubbleStyle) {
  const lobes = doubleLobes(box, style);
  const origin = lobeJunction(lobes);
  const points: (Point & { angle: number })[] = [];
  function add(p: Point) {
    points.push({ ...p, angle: Math.atan2(p.y - origin.y, p.x - origin.x) });
  }

  // Follow both exposed arcs, refining the intersections on just one ellipse
  // so there is a single sharp vertex at each join, even at very different sizes.
  const step = Math.PI / 72;
  for (const [index, lobe] of lobes.entries()) {
    const other = lobes[1 - index];
    const center = lobeCenter(lobe);
    const at = (angle: number) => ({
      x: center.x + Math.cos(angle) * lobe.width / 2,
      y: center.y + Math.sin(angle) * lobe.height / 2,
    });
    let outside = lobeDistance(other, at(-step)) > 1;
    for (let i = 0; i < 144; i++) {
      const angle = i * step;
      const p = at(angle);
      const exposed = lobeDistance(other, p) > 1;
      if (index === 0 && outside !== exposed) {
        let low = angle - step;
        let high = angle;
        for (let n = 0; n < 20; n++) {
          const mid = (low + high) / 2;
          if ((lobeDistance(other, at(mid)) > 1) === exposed) high = mid;
          else low = mid;
        }
        add(at((low + high) / 2));
      }
      if (exposed) add(p);
      outside = exposed;
    }
  }
  return points.sort((a, b) => a.angle - b.angle);
}
