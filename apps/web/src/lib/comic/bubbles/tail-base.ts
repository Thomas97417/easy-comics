import { clamp } from "../geometry";
import type { Point } from "../geometry";
import { bottomIntersection, hasSquareCorners } from "./body-outline";
import type { BubbleLayout } from "./layout";

export function bubbleTailBase({ box, style, span, radius }: BubbleLayout) {
  const reachesCorners = style.tailShape !== "dots" && hasSquareCorners(style.shape, radius);
  const insetBase = style.tailShape === "dots" || style.shape === "oval" ||
    style.shape === "cloud" || style.shape === "burst";
  const margin = box.width * (reachesCorners ? 0 : insetBase ? 0.14 : 0.02);
  const min = box.x + margin;
  const max = box.x + box.width - margin;
  const minWidth = Math.min(span * 0.04, max - min);
  const width = clamp(span * (style.tailWidth / 100), minWidth, max - min);
  const half = width / 2;
  const center = clamp(span * (style.tailPosition / 100), min + half, max - half);
  const left = center - half;
  const right = center + half;
  // Recover the exact endpoints after converting the saved percentages back to pixels.
  return {
    left: left - min < 1e-6 ? min : left,
    right: max - right < 1e-6 ? max : right,
    min, max, minWidth, reachesCorners,
  };
}

export function bubbleTailSettings(layout: BubbleLayout) {
  const { style, span, depth, tip, reach } = layout;
  const { left, right } = bubbleTailBase(layout);
  const percent = (value: number, dimension: number) => Number(((value / dimension) * 100).toFixed(1));
  return {
    tailShape: style.tailShape,
    tailSide: style.tailSide,
    tailPosition: percent((left + right) / 2, span),
    tailWidth: percent(right - left, span),
    tailTip: percent(tip.x, span),
    tailReach: percent(reach, depth),
  };
}

export function bubbleTailAnchors(outline: Point[], layout: BubbleLayout) {
  const base = bubbleTailBase(layout);
  const left = bottomIntersection(outline, base.left);
  const right = bottomIntersection(outline, base.right);
  if (!left || !right) return;
  return {
    left: { ...left, atCorner: base.reachesCorners && left.x === base.min },
    right: { ...right, atCorner: base.reachesCorners && right.x === base.max },
  };
}

export type BubbleTailAnchors = NonNullable<ReturnType<typeof bubbleTailAnchors>>;
