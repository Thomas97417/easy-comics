import { clamp, localOffset, pointInLayer, type Point } from "../geometry";
import type { BubbleLayer } from "../model";
import { hasSquareCorners } from "./body-outline";
import { contourPosition } from "./contour";
import { bubbleLayout, type BubbleLayout } from "./layout";
import { bubbleStyleOf, type BubbleStyle } from "./style";
import { bubbleTailBase, tailCoordinates, tailPoint } from "./tail-base";

export type BubbleTailControl = "base-start" | "base-end" | "tip" | "move";
type Attachment = Pick<BubbleStyle, "tailSide" | "tailPosition">;

export function withTip({ transform, span, depth, bottom, style }: BubbleLayout, point: Point): BubbleStyle {
  // The side transform is orthogonal, so its transpose is its inverse.
  const { a = 1, b = 0, c = 0, d = 1, e = 0, f = 0 } = transform;
  const x = point.x - e;
  const y = point.y - f;
  const tailTip = ((a * x + b * y) / span) * 100;
  const tailReach = ((c * x + d * y - bottom) / depth) * 100;
  if (!Number.isFinite(tailTip) || !Number.isFinite(tailReach))
    throw new Error("Agrandissez la bulle pour positionner sa queue.");
  return { ...style, tailTip, tailReach };
}

export function aimBubbleTail(layer: BubbleLayer, target: Point, overrides: Partial<Attachment>): BubbleStyle {
  const { width, height } = layer;
  const point = pointInLayer(layer, target);
  const dx = point.x - width / 2;
  const dy = point.y - height / 2;
  const horizontal = dx < 0 ? "left" : "right";
  const vertical = dy < 0 ? "top" : "bottom";
  const facingSide = Math.abs(dx) * height > Math.abs(dy) * width ? horizontal : vertical;
  const current = bubbleStyleOf(layer);
  const style: BubbleStyle = {
    ...current,
    ...(current.mangaPoints && { mangaTail: undefined }),
    tailSide: overrides.tailSide ?? facingSide,
    tailShape: current.tailShape === "none" ? "pointed" : current.tailShape,
  };
  const aimed = withTip(bubbleLayout({ ...layer, bubbleStyle: style }), point);
  return { ...aimed, tailPosition: overrides.tailPosition ?? clamp(aimed.tailTip, 0, 100) };
}

// Preserve both components of the tip in the moving frame of the contour.
export function moveBubbleTail(layer: BubbleLayer, attachment: Partial<Attachment> & Pick<BubbleStyle, "mangaPoints" | "mangaTail">) {
  const layout = bubbleLayout(layer);
  const { style, tipOnLayer } = layout;
  const { along, outward } = tailCoordinates(bubbleTailBase(layout), tipOnLayer);
  const bubbleStyle = {
    ...style, tailInsetSide: style.tailInsetSide ?? style.tailSide,
    ...(style.mangaPoints && { mangaTail: undefined }), ...attachment,
  };
  const next = bubbleLayout({ ...layer, bubbleStyle });
  return withTip(next, tailPoint(bubbleTailBase(next), along, outward));
}

export function tailAttachment(layout: BubbleLayout, base: ReturnType<typeof bubbleTailBase>, target: typeof base.center) {
  const { style } = layout;
  return {
    ...contourPosition(base.attachmentBox, target),
    ...(style.shape === "manga" && style.mangaPoints && { mangaTail: target.progress }),
  };
}

export function dragBubbleTail(layer: BubbleLayer, control: BubbleTailControl, delta: Point, snapDistance = 0) {
  if (!delta.x && !delta.y) return;
  const layout = bubbleLayout(layer);
  const { style, baseSpan, tipOnLayer } = layout;
  const offset = localOffset(layer, delta);
  const moved = (point: Point) => ({ x: point.x + offset.x, y: point.y + offset.y });
  if (control === "tip") return withTip(layout, moved(tipOnLayer));

  const base = bubbleTailBase(layout);
  const { contour, center, width } = base;
  if (control === "move") {
    const target = contour.nearest(moved(center));
    if (Math.hypot(target.x - center.x, target.y - center.y) < 1e-6) return;
    return moveBubbleTail(layer, tailAttachment(layout, base, target));
  }

  // Keep the opposite endpoint and the tip stationary, including across the seam.
  const start = control === "base-start";
  const moving = start ? base.start : base.end;
  const direction = start ? -1 : 1;
  let target = contour.nearest(moved(moving));
  if (snapDistance && hasSquareCorners(style.shape, layout.radius)) {
    const corner = base.outline.find((p) => Math.hypot(p.x - target.x, p.y - target.y) <= snapDistance);
    if (corner) target = contour.nearest(corner);
  }
  const shift = target.offset - moving.offset;
  const travel = shift - Math.round(shift / contour.length) * contour.length;
  const nextWidth = clamp(width + direction * travel, base.minWidth, base.maxWidth);
  if (Math.abs(nextWidth - width) < 1e-6) return;
  const nextCenter = contour.at(center.offset + direction * (nextWidth - width) / 2);
  const bubbleStyle = {
    ...style, ...tailAttachment(layout, base, nextCenter),
    tailInsetSide: style.tailInsetSide ?? style.tailSide,
    tailWidth: (nextWidth / baseSpan) * 100,
  };
  return withTip(bubbleLayout({ ...layer, bubbleStyle }), tipOnLayer);
}
