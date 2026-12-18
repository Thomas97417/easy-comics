import type { BubbleLayer } from "../model";
import { paintText } from "../paint-text";
import { traceOutline } from "./body-outline";
import { bubbleLayout } from "./layout";
import type { BubbleLayout } from "./layout";
import { strokePencil } from "./pencil";
import { bubbleTailBase, tailCoordinates } from "./tail-base";
import { traceAttachedTail, traceTailEdges, traceThoughtDots } from "./tail-outline";

type BubbleArtwork = Pick<BubbleLayer, "width" | "height" | "fill" | "border" | "borderColor" | "bubbleStyle">;

export function paintBubble(context: CanvasRenderingContext2D, bubble: BubbleArtwork | BubbleLayer) {
  const layout = bubbleLayout(bubble);
  const { style, border, tipOnLayer: tip } = layout;
  const base = bubbleTailBase(layout);
  const path = new Path2D();
  let rearTail: Path2D | undefined;
  if (style.tailShape === "none" || style.tailShape === "dots") {
    traceOutline(path, base.outline);
    if (style.tailShape === "dots") {
      rearTail = new Path2D();
      traceThoughtDots(rearTail, base, tip);
    }
  } else if (tailCoordinates(base, tip).outward <= 0) {
    traceOutline(path, base.outline);
    rearTail = new Path2D();
    rearTail.moveTo(base.start.x, base.start.y);
    traceTailEdges(rearTail, base, tip, style.tailShape);
  } else {
    traceAttachedTail(path, base);
    traceTailEdges(path, base, tip, style.tailShape);
    path.closePath();
  }
  context.save();
  const filled = bubble.fill !== "transparent";
  if (filled) context.fillStyle = bubble.fill;
  if (border > 0) {
    context.strokeStyle = bubble.borderColor;
    context.lineWidth = border;
    context.lineCap = "round";
    context.lineJoin = "round";
    if (style.outline === "dashed") context.setLineDash([border * 2.4, border * 2]);
    if (style.outline === "dotted") context.setLineDash([0, border * 2.4]);
  }
  if (rearTail) paintBehindBody(context, layout, path, rearTail, filled);
  if (filled) context.fill(path);
  if ("text" in bubble) {
    context.save();
    context.clip(path);
    paintText(context, bubble, border, layout);
    context.restore();
  }
  if (border > 0) strokeOutline(context, path, layout);
  context.restore();
}

function strokeOutline(context: CanvasRenderingContext2D, path: Path2D, layout: BubbleLayout) {
  if (layout.style.outline === "pencil") strokePencil(context, path);
  else context.stroke(path);
}

function paintBehindBody(
  context: CanvasRenderingContext2D,
  layout: BubbleLayout,
  body: Path2D,
  tail: Path2D,
  filled: boolean,
) {
  const { span, depth, border, tipOnLayer: tip } = layout;
  // When the tip crosses the bubble, keep the tail below the body and its text.
  const padding = span + depth;
  const left = Math.min(0, tip.x) - padding;
  const top = Math.min(0, tip.y) - padding;
  const outside = new Path2D();
  outside.rect(left, top, Math.max(padding, tip.x) + padding - left, Math.max(padding, tip.y) + padding - top);
  outside.addPath(body);
  context.save();
  context.clip(outside, "evenodd");
  if (filled) context.fill(tail);
  if (border > 0) strokeOutline(context, tail, layout);
  context.restore();
}
