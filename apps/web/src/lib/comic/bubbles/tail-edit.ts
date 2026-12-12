import { clamp, rotate } from "../geometry";
import type { Point } from "../geometry";
import type { BubbleLayer } from "../model";
import { bubbleLayout } from "./layout";
import { bubbleTailBase } from "./tail-base";

export type BubbleTailControl = "base-start" | "base-end" | "tip";

export function dragBubbleTail(layer: BubbleLayer, control: BubbleTailControl, delta: Point) {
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
  const left = control === "base-start"
    ? clamp(base.left + along, base.min, base.right - base.minWidth)
    : base.left;
  const right = control === "base-end"
    ? clamp(base.right + along, base.left + base.minWidth, base.max)
    : base.right;
  if (Math.abs(left - base.left) + Math.abs(right - base.right) < 1e-6) return;
  return {
    ...style,
    tailPosition: ((left + right) / (2 * span)) * 100,
    tailWidth: ((right - left) / span) * 100,
  };
}
