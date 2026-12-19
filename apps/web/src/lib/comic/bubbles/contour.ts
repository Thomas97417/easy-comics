import { clamp, type Point } from "../geometry";
import type { BubbleBounds } from "./layout";
import type { BubbleTailSide } from "./style";

// Measure clockwise around the silhouette. For lobes and spikes use their
// smooth envelope as the ruler, so a single spike can't consume the whole base.
export function bubbleContour(points: Point[], guide = points) {
  let length = 0;
  const edges = points.map((start, segment) => {
    const end = points[(segment + 1) % points.length];
    const x = end.x - start.x;
    const y = end.y - start.y;
    const next = guide[(segment + 1) % guide.length];
    const size = Math.hypot(next.x - guide[segment].x, next.y - guide[segment].y);
    const offset = length;
    length += size;
    return { start, x, y, segment, size, offset };
  }).filter((edge) => edge.size > 0);

  function at(distance: number) {
    const offset = ((distance % length) + length) % length;
    const edge = edges.find((edge) => edge.offset + edge.size > offset) ?? edges[0];
    const fraction = (offset - edge.offset) / edge.size;
    return {
      x: edge.start.x + edge.x * fraction,
      y: edge.start.y + edge.y * fraction,
      segment: edge.segment, offset, progress: (edge.segment + fraction) / points.length,
    };
  }

  // A point on a free contour may be hidden behind another edge on the
  // same ray. Store its segment and fraction independently of aspect ratio.
  function atProgress(progress: number) {
    const position = progress * points.length;
    const edge = edges.find(e => e.segment === Math.floor(position)) ?? edges[0];
    return at(edge.offset + (position % 1) * edge.size);
  }

  function nearest(point: Point) {
    let best = Infinity;
    let offset = 0;
    for (const edge of edges) {
      const dx = point.x - edge.start.x;
      const dy = point.y - edge.start.y;
      const fraction = clamp((dx * edge.x + dy * edge.y) / (edge.x ** 2 + edge.y ** 2), 0, 1);
      const distance = (dx - edge.x * fraction) ** 2 + (dy - edge.y * fraction) ** 2;
      if (distance < best) {
        best = distance;
        offset = edge.offset + fraction * edge.size;
      }
    }
    return at(offset);
  }

  // Project a side and percentage onto the outline from the attachment origin.
  function attachment(box: BubbleBounds, side: BubbleTailSide, position: number) {
    const t = clamp(position / 100, 0, 1) - 0.5;
    const x = (side === "left" ? -0.5 : side === "right" ? 0.5 : t) * box.width;
    const y = (side === "top" ? -0.5 : side === "bottom" ? 0.5 : t) * box.height;
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    for (const edge of edges) {
      const dx = edge.start.x - cx;
      const dy = edge.start.y - cy;
      const cross = x * edge.y - y * edge.x;
      if (cross <= 0) continue;
      const fraction = (dx * y - dy * x) / cross;
      if (fraction >= -1e-8 && fraction <= 1 + 1e-8)
        return at(edge.offset + clamp(fraction, 0, 1) * edge.size);
    }
    return nearest({ x: cx + x, y: cy + y });
  }

  return { length, at, atProgress, nearest, attachment };
}

export function contourPosition(box: BubbleBounds, point: Point) {
  const x = (point.x - box.x) / box.width - 0.5;
  const y = (point.y - box.y) / box.height - 0.5;
  const horizontal = Math.abs(x) <= Math.abs(y);
  const tailSide: BubbleTailSide = horizontal ? (y < 0 ? "top" : "bottom") : (x < 0 ? "left" : "right");
  const fraction = !x && !y ? 0 : horizontal ? x / Math.abs(y) : y / Math.abs(x);
  return { tailSide, tailPosition: clamp(50 + 50 * fraction, 0, 100) };
}
