import { clamp } from "../geometry";
import type { Point } from "../geometry";
import type { BubbleLayer } from "../model";
import { bubbleStyleOf, bubbleTailLength, tailIsHorizontal } from "./style";

export type BubbleBounds = Point & { width: number; height: number };

export function bubbleLayout(layer: Pick<BubbleLayer, "width" | "height" | "border" | "bubbleStyle">) {
  const { width, height } = layer;
  const style = bubbleStyleOf(layer);
  const { tailSide } = style;
  const horizontal = tailIsHorizontal(tailSide);
  const span = horizontal ? width : height;
  const depth = horizontal ? height : width;
  const length = bubbleTailLength(style, depth);
  const border = Math.min(layer.border, width / 4, height / 4);
  const inset = border / 2;

  // Build every outline with the tail along the bottom, then reflect or swap the axes.
  const transform: DOMMatrix2DInit = {
    bottom: {},
    top: { d: -1, f: height },
    right: { a: 0, b: 1, c: 1, d: 0 },
    left: { a: 0, b: 1, c: -1, d: 0, e: width },
  }[tailSide];
  const box = { x: inset, y: inset, width: span - border, height: depth - length - border };
  const body = {
    x: tailSide === "left" ? length : 0,
    y: tailSide === "top" ? length : 0,
    width: horizontal ? width : width - length,
    height: horizontal ? height - length : height,
  };
  const tip = { x: clamp((span * style.tailTip) / 100, inset, span - inset), y: depth - inset };
  const tipOnLayer = {
    x: (transform.a ?? 1) * tip.x + (transform.c ?? 0) * tip.y + (transform.e ?? 0),
    y: (transform.b ?? 0) * tip.x + (transform.d ?? 1) * tip.y + (transform.f ?? 0),
  };
  const radius = Math.min(
    style.cornerRadius,
    box.width / 2,
    box.height / 2,
    layer.bubbleStyle ? Infinity : width / 4,
  );
  return { style, span, length, border, box, body, radius, tip, tipOnLayer, transform };
}
