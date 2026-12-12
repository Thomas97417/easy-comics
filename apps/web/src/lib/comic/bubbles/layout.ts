import { clamp } from "../geometry";
import type { Point } from "../geometry";
import type { BubbleLayer } from "../model";
import { bubbleStyleOf, bubbleTailInset, tailIsHorizontal } from "./style";

export type BubbleBounds = Point & { width: number; height: number };

export function bubbleLayout(layer: Pick<BubbleLayer, "width" | "height" | "border" | "bubbleStyle">) {
  const { width, height } = layer;
  const style = bubbleStyleOf(layer);
  const { tailSide } = style;
  const horizontal = tailIsHorizontal(tailSide);
  const span = horizontal ? width : height;
  const depth = horizontal ? height : width;
  const tailInset = bubbleTailInset(style, depth);
  const border = Math.min(layer.border, width / 4, height / 4);
  const inset = border / 2;

  // Build every outline with the tail along the bottom, then reflect or swap the axes.
  const transform: DOMMatrix2DInit = {
    bottom: {},
    top: { d: -1, f: height },
    right: { a: 0, b: 1, c: 1, d: 0 },
    left: { a: 0, b: 1, c: -1, d: 0, e: width },
  }[tailSide];
  const box = { x: inset, y: inset, width: span - border, height: depth - tailInset - border };
  const body = {
    x: tailSide === "left" ? tailInset : 0,
    y: tailSide === "top" ? tailInset : 0,
    width: horizontal ? width : width - tailInset,
    height: horizontal ? height - tailInset : height,
  };
  const bottom = box.y + box.height;
  const reach = style.tailReach === undefined ? tailInset : depth * (style.tailReach / 100);
  const tipX = span * (style.tailTip / 100);
  const legacyTip = style.tailReach === undefined && style.tailTip >= 0 && style.tailTip <= 100;
  const tip = {
    x: legacyTip ? clamp(tipX, inset, span - inset) : tipX,
    y: bottom + reach,
  };
  const radius = Math.min(
    style.cornerRadius,
    box.width / 2,
    box.height / 2,
    layer.bubbleStyle ? Infinity : width / 4,
  );
  return { style, span, depth, bottom, reach, legacyTip, border, box, body, radius, tip, transform };
}

export type BubbleLayout = ReturnType<typeof bubbleLayout>;

export function bubblePointOnLayer(point: Point, transform: DOMMatrix2DInit) {
  return {
    x: (transform.a ?? 1) * point.x + (transform.c ?? 0) * point.y + (transform.e ?? 0),
    y: (transform.b ?? 0) * point.x + (transform.d ?? 1) * point.y + (transform.f ?? 0),
  };
}
