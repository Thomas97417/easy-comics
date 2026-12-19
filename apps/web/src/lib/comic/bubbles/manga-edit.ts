import { cropOutline, validPolygon } from "@my-better-t-app/backend/panel-shapes";
import { clamp, distanceToSegmentSquared, localOffset, pointInLayer, selectionBounds, type Point } from "../geometry";
import type { BubbleLayer, LayerUpdate } from "../model";
import { contourPosition } from "./contour";
import { bubbleLayout, frameForBody } from "./layout";
import { mangaHandles, maxMangaPoints } from "./manga-curve";
import type { MangaPoint } from "./style";
import { bubbleTailBase, tailCoordinates, tailPoint } from "./tail-base";
import { moveBubbleTail, withTip } from "./tail-edit";

export function resetManga(layer: BubbleLayer) {
  const { style } = bubbleLayout(layer);
  if (!style.mangaPoints) return style;
  return style.tailShape === "none"
    ? { ...style, mangaPoints: undefined, mangaTail: undefined }
    : moveBubbleTail(layer, { mangaPoints: undefined });
}

function winding(points: Point[]) {
  return points.reduce((sum, p, i) => {
    const next = points[(i + 1) % points.length];
    return sum + p.x * next.y - p.y * next.x;
  }, 0);
}

export function clockwise(points: MangaPoint[]) {
  return winding(points) < 0 ? [...points].reverse() : points;
}

// Points in the old layer's local coordinates may extend beyond its frame.
// Reframe once, leaving the other control points stationary on the page.
export function reshapeManga(layer: BubbleLayer, points: MangaPoint[], redraw = false): LayerUpdate | undefined {
  if (layer.locked || layer.bubbleStyle?.shape !== "manga" || points.length < 3 || points.length > maxMangaPoints) return;
  const { left, top, width, height, polygon } = cropOutline({ width: 1, height: 1 }, points);
  if (Math.min(width, height) < 8 || Math.max(width, height) > 8000 || !validPolygon(polygon) || winding(polygon) <= 0) return;
  const mangaPoints = polygon.map((p, i) => points[i].corner ? { ...p, corner: true } : p);
  const before = bubbleLayout(layer);
  const { style } = before;
  const size = frameForBody({ x: left, y: top, width, height }, before);
  const next = { ...style, mangaPoints, mangaTail: undefined };
  const after = bubbleLayout({ ...size, border: layer.border, bubbleStyle: next });
  const x = left - after.box.x, y = top - after.box.y;
  const frame = selectionBounds(layer, { x, y, ...size });
  if (style.tailShape === "none") return { ...frame, bubbleStyle: next };

  const oldBase = bubbleTailBase(before);
  const base = bubbleTailBase(after);
  const center = redraw ? base.center : style.mangaPoints?.length === points.length
    ? base.contour.atProgress(oldBase.center.progress)
    : base.contour.nearest({ x: oldBase.center.x - x, y: oldBase.center.y - y });
  const anchored = bubbleLayout({ ...after, bubbleStyle: {
    ...next, ...contourPosition(after.box, center), mangaTail: center.progress,
    tailWidth: clamp(100 * oldBase.width / after.baseSpan, 4, 100),
    tailInsetSide: style.tailInsetSide ?? style.tailSide,
  } });
  const { along, outward } = tailCoordinates(oldBase, before.tipOnLayer);
  const tip = tailPoint(bubbleTailBase(anchored), along, outward);
  return { ...frame, bubbleStyle: withTip(anchored, tip) };
}

export function dragMangaPoint(layer: BubbleLayer, index: number, delta: Point) {
  const { box, style } = bubbleLayout(layer);
  const points = mangaHandles(box, style.mangaPoints, style.relief);
  const p = points[index];
  if (!p) return;
  const { x, y } = localOffset(layer, delta);
  points[index] = { ...p, x: p.x + x, y: p.y + y };
  return reshapeManga(layer, points);
}

// Keep the most significant turns of a closed stroke, irrespective of how
// often the pen reported a position. A short gap at the end closes itself.
function simplify(stroke: Point[], tolerance: number) {
  const last = stroke.length;
  const indices = [0, last];
  while (indices.length <= maxMangaPoints) {
    let best = tolerance ** 2, at = 0, insert = 0;
    for (let j = 1; j < indices.length; j++) {
      const start = indices[j - 1], end = indices[j];
      const a = stroke[start], b = stroke[end % last];
      for (let i = start + 1; i < end; i++) {
        const error = distanceToSegmentSquared(stroke[i], a, b);
        if (error > best) {
          best = error;
          at = i;
          insert = j;
        }
      }
    }
    if (!insert) break;
    indices.splice(insert, 0, at);
  }
  return indices.slice(0, -1).map(i => stroke[i]);
}

export function drawManga(layer: BubbleLayer, pagePoints: Point[], scale: number) {
  if (pagePoints.length < 3) return;
  const stroke = pagePoints.map(p => pointInLayer(layer, p));
  const { width, height } = cropOutline({ width: 1, height: 1 }, stroke);
  if (Math.min(width, height) * scale < 12) return;
  const tolerance = Math.max(2 / scale, Math.min(width, height) * 0.016);
  // Trim a small overshoot when the pen crosses the start between samples.
  const radius = Math.max(6 / scale, tolerance * 2);
  for (let i = stroke.length - 1; i >= 3; i--) {
    if (Math.hypot(stroke[i].x - stroke[0].x, stroke[i].y - stroke[0].y) > radius * 3) break;
    if (distanceToSegmentSquared(stroke[0], stroke[i - 1], stroke[i]) <= radius ** 2) stroke.length = i;
  }
  const knots = simplify(stroke, tolerance);
  const points = knots.map((p, i) => {
    // Keep distinct pen turns sharp. Rounding them can push a long side
    // well outside the line the author actually drew.
    const a = knots.at(i - 1)!, b = knots[(i + 1) % knots.length];
    const dot = (p.x - a.x) * (b.x - p.x) + (p.y - a.y) * (b.y - p.y);
    const lengths = Math.hypot(p.x - a.x, p.y - a.y) * Math.hypot(b.x - p.x, b.y - p.y);
    return dot < 0.25 * lengths ? { ...p, corner: true } : p;
  });
  return reshapeManga(layer, clockwise(points), true);
}
