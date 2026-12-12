import { clamp, rotate } from "../geometry";
import type { Point } from "../geometry";
import type { BubbleLayer } from "../model";
import { bubbleLayout } from "./layout";
import { bubbleTailBase } from "./tail-base";

export type BubbleTailControl = "base-start" | "base-end" | "tip";

export function dragBubbleTail(layer: BubbleLayer, control: BubbleTailControl, delta: Point, snapDistance = 0) {
  const layout = bubbleLayout(layer);
  const { style, span, depth, tip, reach, transform } = layout;
  const local = rotate(delta, -layer.rotation);
  const x = layer.flipX ? -local.x : local.x;
  const y = layer.flipY ? -local.y : local.y;

  // The side transform is orthogonal, so its transpose maps motion back to tail coordinates.
  const along = (transform.a ?? 1) * x + (transform.b ?? 0) * y;
  const outward = (transform.c ?? 0) * x + (transform.d ?? 1) * y;
  if (control === "tip") {
    if (!along && !outward) return;
    return {
      ...style,
      tailTip: ((tip.x + along) / span) * 100,
      tailReach: ((reach + outward) / depth) * 100,
    };
  }

  const base = bubbleTailBase(layout);
  const movingStart = control === "base-start";
  const min = movingStart ? base.min : base.left + base.minWidth;
  const max = movingStart ? base.right - base.minWidth : base.max;
  const corner = movingStart ? min : max;
  const movingTowardCorner = movingStart ? along < 0 : along > 0;
  const proposed = clamp((movingStart ? base.left : base.right) + along, min, max);
  const snapToCorner = base.reachesCorners && movingTowardCorner && Math.abs(corner - proposed) <= snapDistance;
  const position = snapToCorner ? corner : proposed;
  const left = movingStart ? position : base.left;
  const right = movingStart ? base.right : position;
  if (Math.abs(left - base.left) + Math.abs(right - base.right) < 1e-6) return;
  return {
    ...style,
    tailPosition: ((left + right) / (2 * span)) * 100,
    tailWidth: ((right - left) / span) * 100,
  };
}
