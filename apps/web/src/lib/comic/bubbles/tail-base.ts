import { clamp } from "../geometry";
import type { Point } from "../geometry";
import { bottomIntersection } from "./body-outline";
import type { BubbleLayout } from "./layout";

export function bubbleTailBase({ box, style, span }: BubbleLayout) {
  const insetBase = style.tailShape === "dots" || style.shape === "oval" ||
    style.shape === "cloud" || style.shape === "burst";
  const margin = box.width * (insetBase ? 0.14 : 0.02);
  const min = box.x + margin;
  const max = box.x + box.width - margin;
  const minWidth = Math.min(span * 0.04, max - min);
  const width = clamp(span * (style.tailWidth / 100), minWidth, max - min);
  const half = width / 2;
  const center = clamp(span * (style.tailPosition / 100), min + half, max - half);
  return { left: center - half, right: center + half, min, max, minWidth };
}

export function bubbleTailAnchors(outline: Point[], layout: BubbleLayout) {
  const base = bubbleTailBase(layout);
  const left = bottomIntersection(outline, base.left);
  const right = bottomIntersection(outline, base.right);
  return left && right ? { left, right } : undefined;
}

export type BubbleTailAnchors = NonNullable<ReturnType<typeof bubbleTailAnchors>>;
