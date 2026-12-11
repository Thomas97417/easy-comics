import type { BubbleLayer } from "../model";
import { paintText } from "../paint-text";
import { bubbleBodyOutline, outlineRelief, traceOutline } from "./body-outline";
import { bubbleLayout } from "./layout";
import { traceAttachedTail, traceThoughtDots } from "./tail-outline";

type BubbleArtwork = Pick<BubbleLayer, "width" | "height" | "fill" | "border" | "borderColor" | "bubbleStyle">;

export function paintBubble(context: CanvasRenderingContext2D, bubble: BubbleArtwork | BubbleLayer) {
  const layout = bubbleLayout(bubble);
  const { style, box, body, radius, border, transform } = layout;
  const outline = bubbleBodyOutline(box, style, radius);
  const shape = new Path2D();
  if (style.tailShape === "none" || style.tailShape === "dots" || !traceAttachedTail(shape, outline, layout)) {
    traceOutline(shape, outline);
    if (style.tailShape === "dots") traceThoughtDots(shape, layout);
  }
  const path = new Path2D();
  path.addPath(shape, transform);

  context.save();
  if (bubble.fill !== "transparent") {
    context.fillStyle = bubble.fill;
    context.fill(path);
  }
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
  if (border > 0) {
    context.strokeStyle = bubble.borderColor;
    context.lineWidth = border;
    context.lineCap = "round";
    context.lineJoin = "round";
    if (style.outline === "dashed") context.setLineDash([border * 2.4, border * 2]);
    if (style.outline === "dotted") context.setLineDash([0, border * 2.4]);
    context.stroke(path);
  }
  context.restore();
}
