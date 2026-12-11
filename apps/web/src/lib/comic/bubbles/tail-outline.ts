import { clamp } from "../geometry";
import type { Point } from "../geometry";
import { bottomIntersection } from "./body-outline";
import type { bubbleLayout } from "./layout";

type Layout = ReturnType<typeof bubbleLayout>;

export function traceAttachedTail(path: Path2D, outline: Point[], layout: Layout) {
  const { box, style, span, tip, length } = layout;
  const organic = style.shape === "oval" || style.shape === "cloud" || style.shape === "burst";
  const margin = box.width * (organic ? 0.14 : 0.02);
  const width = Math.min((span * style.tailWidth) / 100, box.width - 2 * margin);
  const half = width / 2;
  const right = box.x + box.width;
  const center = clamp((span * style.tailPosition) / 100, box.x + margin + half, right - margin - half);
  const start = bottomIntersection(outline, center + half);
  const end = bottomIntersection(outline, center - half);
  if (!start || !end) return false;

  // Skip the section under the tail so the body and tail share a single stroked outline.
  path.moveTo(end.x, end.y);
  for (let step = 1; step <= outline.length; step++) {
    const segment = (end.segment + step) % outline.length;
    path.lineTo(outline[segment].x, outline[segment].y);
    if (segment === start.segment) break;
  }
  path.lineTo(start.x, start.y);

  const bottom = box.y + box.height;
  path.lineTo(start.x, bottom);
  if (style.tailShape === "curved") {
    const bend = center + (tip.x - center) * 0.24;
    const controlY = bottom + length * 0.65;
    path.quadraticCurveTo(clamp(bend + half * 0.76, box.x, right), controlY, tip.x, tip.y);
    path.quadraticCurveTo(clamp(bend - half * 0.44, box.x, right), controlY, end.x, bottom);
  } else if (style.tailShape === "lightning") {
    const direction = tip.x < center ? -1 : 1;
    const first = lightningJoint(layout, center + (tip.x - center) * 0.70, half * 0.63, 0.32);
    const second = lightningJoint(layout, center + (tip.x - center) * 0.35 - direction * width * 0.26, half * 0.44, 0.57);
    path.lineTo(first.right, first.y);
    path.lineTo(second.right, second.y);
    path.lineTo(tip.x, tip.y);
    path.lineTo(second.left, second.y);
    path.lineTo(first.left, first.y);
    path.lineTo(end.x, bottom);
  } else {
    path.lineTo(tip.x, tip.y);
    path.lineTo(end.x, bottom);
  }
  path.closePath();
  return true;
}

function lightningJoint({ box, length }: Layout, x: number, half: number, progress: number) {
  const center = clamp(x, box.x + half, box.x + box.width - half);
  return { left: center - half, right: center + half, y: box.y + box.height + length * progress };
}

export function traceThoughtDots(path: Path2D, layout: Layout) {
  const { box, style, span, tip, length } = layout;
  const originX = clamp((span * style.tailPosition) / 100, box.x + box.width * 0.14, box.x + box.width * 0.86);
  const largest = Math.min((span * style.tailWidth) / 290, length * 0.17);
  for (const [index, progress] of [0.26, 0.57, 0.85].entries()) {
    const radius = largest * (1 - index * 0.24);
    const x = clamp(originX + (tip.x - originX) * progress, box.x + radius, box.x + box.width - radius);
    // Keep the circles clear of the body and inside the tail strip, even near a corner.
    const y = tip.y - length + length * progress;
    path.moveTo(x + radius, y);
    path.arc(x, y, radius, 0, Math.PI * 2);
    path.closePath();
  }
}
