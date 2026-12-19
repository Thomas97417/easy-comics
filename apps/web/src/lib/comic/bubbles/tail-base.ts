import { clamp, type Point } from "../geometry";
import { bubbleBodyOutline } from "./body-outline";
import { bubbleContour } from "./contour";
import { doubleLobes, lobeJunction } from "./double-geometry";
import type { BubbleLayout } from "./layout";

export function bubbleTailSettings(layout: BubbleLayout) {
  const { style, span, baseSpan, depth, tip, reach } = layout;
  const percent = (value: number, dimension: number) => Number(((value / dimension) * 100).toFixed(1));
  return {
    tailShape: style.tailShape,
    tailSide: style.tailSide,
    tailPosition: Number(style.tailPosition.toFixed(1)),
    tailWidth: percent(bubbleTailBase(layout).width, baseSpan),
    tailTip: percent(tip.x, span),
    tailReach: percent(reach, depth),
  };
}

export function bubbleTailBase(layout: BubbleLayout) {
  const { box, radius, style, baseSpan } = layout;
  const outline = bubbleBodyOutline(box, style, radius);
  const lobed = style.shape === "cloud" || style.shape === "burst";
  const contour = bubbleContour(outline, lobed ? bubbleBodyOutline(box, style, radius, 0) : outline);
  const origin = style.shape === "double" && style.lobes ? lobeJunction(doubleLobes(box, style)) : null;
  const attachmentBox = origin ? { ...box, x: origin.x - box.width / 2, y: origin.y - box.height / 2 } : box;
  const center = style.shape === "manga" && style.mangaPoints && style.mangaTail !== undefined
    ? contour.atProgress(style.mangaTail)
    : contour.attachment(attachmentBox, style.tailSide, style.tailPosition);
  const minWidth = baseSpan * 0.04;
  const maxWidth = Math.min(baseSpan, contour.length / 3);
  const width = clamp(baseSpan * (style.tailWidth / 100), minWidth, maxWidth);
  const start = contour.at(center.offset - width / 2);
  const end = contour.at(center.offset + width / 2);

  // The chord turns progressively as the two ends pass a corner. On lobed
  // bodies use the envelope normal so the tail doesn't turn with every spike.
  let x = start.x - end.x;
  let y = start.y - end.y;
  if (lobed) {
    x = (center.y - box.y - box.height / 2) / box.height ** 2;
    y = -(center.x - box.x - box.width / 2) / box.width ** 2;
  }
  const length = Math.hypot(x, y);
  const tangent = { x: x / length, y: y / length };
  return { outline, contour, attachmentBox, start, end, center, width, minWidth, maxWidth, tangent };
}

export type BubbleTailBase = ReturnType<typeof bubbleTailBase>;

export function tailCoordinates({ center, tangent }: BubbleTailBase, point: Point) {
  const x = point.x - center.x;
  const y = point.y - center.y;
  return { along: x * tangent.x + y * tangent.y, outward: y * tangent.x - x * tangent.y };
}

export function tailPoint({ center, tangent }: BubbleTailBase, along: number, outward: number) {
  return {
    x: center.x + along * tangent.x - outward * tangent.y,
    y: center.y + along * tangent.y + outward * tangent.x,
  };
}
