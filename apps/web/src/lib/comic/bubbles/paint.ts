import type { BubbleLayer } from "../model";
import { paintText } from "../paint-text";
import { bubbleBodyOutline, outlineRelief, traceOutline } from "./body-outline";
import { bubbleLayout } from "./layout";
import type { BubbleLayout } from "./layout";
import { bubbleTailAnchors } from "./tail-base";
import { traceAttachedTail, traceTailEdges, traceThoughtDots } from "./tail-outline";

type BubbleArtwork = Pick<BubbleLayer, "width" | "height" | "fill" | "border" | "borderColor" | "bubbleStyle">;

export function paintBubble(context: CanvasRenderingContext2D, bubble: BubbleArtwork | BubbleLayer) {
  const layout = bubbleLayout(bubble);
  const { style, box, body, radius, border, transform, reach, legacyTip } = layout;
  const outline = bubbleBodyOutline(box, style, radius);
  const anchors = style.tailShape === "none" || style.tailShape === "dots"
    ? undefined
    : bubbleTailAnchors(outline, layout);
  const shape = new Path2D();
  let rearTail: Path2D | undefined;
  if (anchors && reach >= 0) {
    traceAttachedTail(shape, outline, anchors, layout);
  } else {
    traceOutline(shape, outline);
    if (style.tailShape === "dots") {
      if (!legacyTip) rearTail = new Path2D();
      traceThoughtDots(rearTail ?? shape, layout);
    } else if (anchors) {
      rearTail = new Path2D();
      rearTail.moveTo(anchors.right.x, anchors.right.y);
      traceTailEdges(rearTail, anchors.left, anchors.right, layout);
    }
  }
  const path = new Path2D();
  path.addPath(shape, transform);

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
  if (rearTail) paintBehindBody(context, layout, shape, rearTail, filled);
  if (filled) context.fill(path);
  if ("text" in bubble) {
    context.save();
    const textClip = new Path2D();
    textClip.rect(body.x, body.y, body.width, body.height);
    context.clip(path);
    context.clip(textClip);
    // Fit a rectangle inside the curved bodies and the valleys of the lobes or spikes.
    const margin = style.shape === "rectangle" || style.shape === "rounded"
      ? 0
      : (1 - (1 - outlineRelief(style)) / Math.SQRT2) / 2;
    paintText(
      context,
      bubble,
      border,
      {
        x: body.x + body.width * margin,
        y: body.y + body.height * margin,
        width: body.width * (1 - 2 * margin),
        height: body.height * (1 - 2 * margin),
      },
      !!bubble.bubbleStyle,
    );
    context.restore();
  }
  if (border > 0) context.stroke(path);
  context.restore();
}

function paintBehindBody(
  context: CanvasRenderingContext2D,
  { span, depth, border, tip, transform }: BubbleLayout,
  body: Path2D,
  tail: Path2D,
  filled: boolean,
) {
  // When the tip crosses the bubble, keep the tail below the body and its text.
  const padding = span + depth;
  const left = Math.min(0, tip.x) - padding;
  const top = Math.min(0, tip.y) - padding;
  const outside = new Path2D();
  outside.rect(left, top, Math.max(span, tip.x) + padding - left, Math.max(depth, tip.y) + padding - top);
  outside.addPath(body);
  context.save();
  const { a = 1, b = 0, c = 0, d = 1, e = 0, f = 0 } = transform;
  context.transform(a, b, c, d, e, f);
  context.clip(outside, "evenodd");
  if (filled) context.fill(tail);
  if (border > 0) context.stroke(tail);
  context.restore();
}
