import { clamp } from "../geometry";
import type { Point } from "../geometry";
import type { BubbleLayout } from "./layout";
import { bubbleTailBase } from "./tail-base";
import type { BubbleTailAnchors } from "./tail-base";

export function traceAttachedTail(path: Path2D, outline: Point[], anchors: BubbleTailAnchors, layout: BubbleLayout) {
  const { left, right } = anchors;
  // Skip the section under the tail so the body and tail share a single stroked outline.
  path.moveTo(left.x, left.y);
  for (let step = 1; step <= outline.length; step++) {
    const segment = (left.segment + step) % outline.length;
    path.lineTo(outline[segment].x, outline[segment].y);
    if (segment === right.segment) break;
  }
  path.lineTo(right.x, right.y);
  path.lineTo(right.x, layout.bottom);
  traceTailEdges(path, { x: left.x, y: layout.bottom }, { x: right.x, y: layout.bottom }, layout);
  path.closePath();
}

function interpolate(from: number, to: number, fraction: number) {
  return from + (to - from) * fraction;
}

// Trace from the right attachment through the tip to the left attachment.
export function traceTailEdges(path: Path2D, left: Point, right: Point, { box, style, tip }: BubbleLayout) {
  const width = right.x - left.x;
  const half = width / 2;
  const center = left.x + half;
  const min = Math.min(box.x, tip.x);
  const max = Math.max(box.x + box.width, tip.x);
  if (style.tailShape === "curved") {
    const bend = interpolate(center, tip.x, 0.24);
    path.quadraticCurveTo(
      clamp(bend + half * 0.76, min, max), interpolate(right.y, tip.y, 0.65), tip.x, tip.y,
    );
    path.quadraticCurveTo(
      clamp(bend - half * 0.44, min, max), interpolate(left.y, tip.y, 0.65), left.x, left.y,
    );
  } else if (style.tailShape === "lightning") {
    const direction = tip.x < center ? -1 : 1;
    const firstHalf = half * 0.63;
    const secondHalf = half * 0.44;
    const first = clamp(interpolate(center, tip.x, 0.70), min + firstHalf, max - firstHalf);
    const second = clamp(
      interpolate(center, tip.x, 0.35) - direction * width * 0.26, min + secondHalf, max - secondHalf,
    );
    path.lineTo(first + firstHalf, interpolate(right.y, tip.y, 0.32));
    path.lineTo(second + secondHalf, interpolate(right.y, tip.y, 0.57));
    path.lineTo(tip.x, tip.y);
    path.lineTo(second - secondHalf, interpolate(left.y, tip.y, 0.57));
    path.lineTo(first - firstHalf, interpolate(left.y, tip.y, 0.32));
    path.lineTo(left.x, left.y);
  } else {
    path.lineTo(tip.x, tip.y);
    path.lineTo(left.x, left.y);
  }
}

export function traceThoughtDots(path: Path2D, layout: BubbleLayout) {
  const { box, style, span, tip, bottom, reach, legacyTip } = layout;
  const { left, right } = bubbleTailBase(layout);
  const originX = legacyTip
    ? clamp((span * style.tailPosition) / 100, box.x + box.width * 0.14, box.x + box.width * 0.86)
    : (left + right) / 2;
  const distance = legacyTip ? reach : Math.hypot(tip.x - originX, reach);
  if (distance === 0) return;
  const width = legacyTip ? (span * style.tailWidth) / 100 : right - left;
  const largest = Math.min(width / 2.9, distance * 0.17);
  for (const [index, progress] of [0.26, 0.57, 0.85].entries()) {
    const radius = largest * (1 - index * 0.24);
    const fraction = index === 2 && !legacyTip ? 1 - radius / distance : progress;
    const along = interpolate(originX, tip.x, fraction);
    const x = legacyTip ? clamp(along, box.x + radius, box.x + box.width - radius) : along;
    const y = interpolate(bottom, tip.y, fraction);
    path.moveTo(x + radius, y);
    path.arc(x, y, radius, 0, Math.PI * 2);
    path.closePath();
  }
}
