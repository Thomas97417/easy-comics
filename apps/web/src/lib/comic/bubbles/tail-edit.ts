import { clamp, rotate } from "../geometry";
import type { Point } from "../geometry";
import type { BubbleLayer } from "../model";
import { bubbleLayout } from "./layout";
import { bubbleStyleOf, type BubbleStyle } from "./style";
import { bubbleTailBase } from "./tail-base";

export type BubbleTailControl = "base-start" | "base-end" | "tip";

function localOffset(layer: BubbleLayer, offset: Point): Point {
  const { x, y } = rotate(offset, -layer.rotation);
  return { x: layer.flipX ? -x : x, y: layer.flipY ? -y : y };
}

// The side transform is orthogonal, so its transpose maps motion back to tail coordinates.
function tailOffset({ x, y }: Point, { a = 1, b = 0, c = 0, d = 1 }: DOMMatrix2DInit): Point {
  return { x: a * x + b * y, y: c * x + d * y };
}

export function aimBubbleTail(
  layer: BubbleLayer,
  target: Point,
  overrides: Partial<Pick<BubbleStyle, "tailSide" | "tailPosition">>,
): BubbleStyle {
  const { width, height } = layer;
  const offset = localOffset(layer, {
    x: target.x - layer.x - width / 2,
    y: target.y - layer.y - height / 2,
  });
  const horizontal = offset.x < 0 ? "left" : "right";
  const vertical = offset.y < 0 ? "top" : "bottom";
  const facingSide = Math.abs(offset.x) * height > Math.abs(offset.y) * width ? horizontal : vertical;
  const current = bubbleStyleOf(layer);
  const style: BubbleStyle = {
    ...current,
    tailSide: overrides.tailSide ?? facingSide,
    tailShape: current.tailShape === "none" ? "pointed" : current.tailShape,
  };
  const { transform, span, depth, bottom } = bubbleLayout({ ...layer, bubbleStyle: style });
  const tip = tailOffset({
    x: offset.x + width / 2 - (transform.e ?? 0),
    y: offset.y + height / 2 - (transform.f ?? 0),
  }, transform);
  const tailTip = (tip.x / span) * 100;
  const tailReach = ((tip.y - bottom) / depth) * 100;
  if (!Number.isFinite(tailTip) || !Number.isFinite(tailReach))
    throw new Error("Agrandissez la bulle pour positionner sa queue.");
  return {
    ...style,
    tailPosition: overrides.tailPosition ?? clamp(tailTip, 0, 100),
    tailTip,
    tailReach,
  };
}

export function dragBubbleTail(layer: BubbleLayer, control: BubbleTailControl, delta: Point, snapDistance = 0) {
  const layout = bubbleLayout(layer);
  const { style, span, depth, tip, reach, transform } = layout;
  const { x: along, y: outward } = tailOffset(localOffset(layer, delta), transform);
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
