import { clamp } from "../geometry";
import type { Point } from "../geometry";
import type { BubbleLayer } from "../model";
import { bubbleStyleOf, bubbleTailInset, depthWithTail, tailIsHorizontal } from "./style";

export type BubbleBounds = Point & { width: number; height: number };

export function bubbleLayout(layer: Pick<BubbleLayer, "width" | "height" | "border" | "bubbleStyle">) {
  const { width, height } = layer;
  const saved = bubbleStyleOf(layer);
  // Carry the original corner radius into the first edit of an older draft.
  const style = layer.bubbleStyle ?? { ...saved, cornerRadius: Math.min(saved.cornerRadius, width / 4) };
  const { tailSide } = style;
  const horizontal = tailIsHorizontal(tailSide);
  const span = horizontal ? width : height;
  const depth = horizontal ? height : width;
  const strip = style.tailInsetSide ?? tailSide;
  const horizontalStrip = tailIsHorizontal(strip);
  const baseSpan = horizontalStrip ? width : height;
  const tailInset = bubbleTailInset(style, horizontalStrip ? height : width);
  const border = Math.min(layer.border, width / 4, height / 4);
  const inset = border / 2;

  // Only the two numeric tip fields use side-relative coordinates.
  const transform: DOMMatrix2DInit = {
    bottom: {},
    top: { d: -1, f: height },
    right: { a: 0, b: 1, c: 1, d: 0 },
    left: { a: 0, b: 1, c: -1, d: 0, e: width },
  }[tailSide];
  const body = {
    x: strip === "left" ? tailInset : 0,
    y: strip === "top" ? tailInset : 0,
    width: horizontalStrip ? width : width - tailInset,
    height: horizontalStrip ? height - tailInset : height,
  };
  const box = { x: body.x + inset, y: body.y + inset, width: body.width - border, height: body.height - border };
  const bottom = depth - inset - (strip === tailSide ? tailInset : 0);
  const reach = style.tailReach === undefined ? tailInset : depth * (style.tailReach / 100);
  const tipX = span * (style.tailTip / 100);
  const legacyTip = style.tailReach === undefined && style.tailTip >= 0 && style.tailTip <= 100;
  const tip = {
    x: legacyTip ? clamp(tipX, inset, span - inset) : tipX,
    y: bottom + reach,
  };
  const radius = Math.min(style.cornerRadius, box.width / 2, box.height / 2);
  const tipOnLayer = bubblePointOnLayer(tip, transform);
  return { width, height, style, span, baseSpan, depth, bottom, reach, border, box, body, radius, tip, tipOnLayer, transform };
}

export type BubbleLayout = ReturnType<typeof bubbleLayout>;

// Invert the strip reserved by bubbleLayout when editing the body itself.
export function frameForBody(box: BubbleBounds, { style, border }: BubbleLayout) {
  const horizontal = tailIsHorizontal(style.tailInsetSide ?? style.tailSide);
  const width = box.width + border;
  const height = box.height + border;
  return horizontal ? { width, height: depthWithTail(style, height) } : { width: depthWithTail(style, width), height };
}

export function bubblePointOnLayer(point: Point, transform: DOMMatrix2DInit) {
  return {
    x: (transform.a ?? 1) * point.x + (transform.c ?? 0) * point.y + (transform.e ?? 0),
    y: (transform.b ?? 0) * point.x + (transform.d ?? 1) * point.y + (transform.f ?? 0),
  };
}
