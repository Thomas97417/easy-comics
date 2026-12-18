import { clamp, localOffset, resizeFromHandle, selectionBounds, unionBounds, type Point, type ResizeHandle } from "../geometry";
import type { BubbleLayer, LayerUpdate } from "../model";
import { contourPosition } from "./contour";
import { doubleLobes, lobeCenter, lobeDistance, lobeRadius, type LobeIndex, type Lobes } from "./double-geometry";
import { bubbleLayout, type BubbleBounds, type BubbleLayout } from "./layout";
import { depthWithTail, tailIsHorizontal, type BubbleStyle } from "./style";
import { bubbleTailBase, tailCoordinates, tailPoint } from "./tail-base";
import { withTip } from "./tail-edit";

// Only slide the edited ellipse. The centres stay outside each other and
// the two rims overlap by at least a fraction of the smaller radius.
function joined(part: BubbleBounds, fixed: BubbleBounds, original: BubbleBounds) {
  const anchor = lobeCenter(fixed);
  const center = lobeCenter(part);
  let x = center.x - anchor.x;
  let y = center.y - anchor.y;
  if (Math.hypot(x, y) < 1e-6) {
    const start = lobeCenter(original);
    x = start.x - anchor.x;
    y = start.y - anchor.y;
  }
  const direction = { x, y };
  const a = lobeRadius(part, direction);
  const b = lobeRadius(fixed, direction);
  const margin = 0.12 * Math.min(a, b);
  const factor = clamp(1, Math.max(a, b) + margin, a + b - margin);
  return {
    ...part,
    x: anchor.x + x * factor - part.width / 2,
    y: anchor.y + y * factor - part.height / 2,
  };
}

// Invert the strip reserved by bubbleLayout, keeping the stroke and the
// untouched ellipse in the same position in page coordinates.
function frameFor(box: BubbleBounds, { style, border }: BubbleLayout) {
  const horizontal = tailIsHorizontal(style.tailInsetSide ?? style.tailSide);
  const width = box.width + border;
  const height = box.height + border;
  return horizontal ? { width, height: depthWithTail(style, height) } : { width: depthWithTail(style, width), height };
}

function anchorTail(before: BubbleLayout, after: BubbleLayout, original: Lobes) {
  const base = bubbleTailBase(before);
  const error = (lobe: BubbleBounds) => Math.abs(lobeDistance(lobe, base.center) - 1);
  const owner = error(original[0]) < error(original[1]) ? 0 : 1;
  const from = original[owner];
  const to = doubleLobes(after.box, after.style)[owner];
  const { contour, attachmentBox } = bubbleTailBase(after);
  const target = contour.nearest({
    x: to.x + (base.center.x - from.x) * to.width / from.width,
    y: to.y + (base.center.y - from.y) * to.height / from.height,
  });
  const style = {
    ...after.style, ...contourPosition(attachmentBox, target),
    tailInsetSide: before.style.tailInsetSide ?? before.style.tailSide,
    tailWidth: clamp(100 * base.width / after.baseSpan, 4, 100),
  };
  const next = bubbleLayout({ ...after, bubbleStyle: style });
  const { along, outward } = tailCoordinates(base, before.tipOnLayer);
  return withTip(next, tailPoint(bubbleTailBase(next), along, outward));
}

export function editDoubleBubble(
  layer: BubbleLayer, index: LobeIndex, delta: Point, handle?: ResizeHandle, keepAspect = false,
): LayerUpdate | undefined {
  if (layer.locked || layer.bubbleStyle?.shape !== "double" || (!delta.x && !delta.y)) return;
  const layout = bubbleLayout(layer);
  const original = doubleLobes(layout.box, layout.style);
  const part = original[index];
  const offset = localOffset(layer, delta);
  // The round grips sit at 45° on the oval, inset from the box corners.
  const ratio = 2 / (1 + Math.SQRT1_2);
  const target = handle
    ? resizeFromHandle({ ...part, rotation: 0 }, { x: offset.x * ratio, y: offset.y * ratio }, handle, keepAspect, "fractional")
    : { ...part, x: part.x + offset.x, y: part.y + offset.y };
  const changed = joined(target, original[1 - index], part);
  const lobes: Lobes = [...original];
  lobes[index] = changed;
  const box = unionBounds(lobes);
  const relative = (b: BubbleBounds) => ({
    x: (b.x - box.x) / box.width, y: (b.y - box.y) / box.height,
    width: b.width / box.width, height: b.height / box.height,
  });
  const style: BubbleStyle = {
    ...layout.style, lobes: [relative(lobes[0]), relative(lobes[1])],
    firstLobe: lobeCenter(lobes[0]).x < lobeCenter(lobes[1]).x ? "left" : "right",
  };
  const size = frameFor(box, layout);
  const after = bubbleLayout({ ...size, border: layer.border, bubbleStyle: style });
  const frame = selectionBounds(layer, { ...size, x: box.x - after.box.x, y: box.y - after.box.y });
  const bubbleStyle = style.tailShape === "none" ? style : anchorTail(layout, after, original);
  return { ...frame, bubbleStyle };
}
