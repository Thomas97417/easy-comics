import { wrapLine } from "@my-better-t-app/backend/agent/lettering";
import { bubbleLettering } from "./bubbles/lettering";
import type { BubbleLayout } from "./bubbles/layout";
import { textFont } from "./fonts";
import { clamp } from "./geometry";
import type { TextLayer } from "./model";

function plainLettering(context: CanvasRenderingContext2D, layer: TextLayer, border: number, stroke: number) {
  const filled = layer.fill !== "transparent";
  const fillPadding = filled ? Math.min(layer.width * 0.1, 18) : 0;
  const padding = Math.min(layer.width / 2, fillPadding + (stroke > 0 ? border + stroke : 0));
  const width = Math.max(1, layer.width - padding * 2);
  const inset = Math.min(layer.height / 2, border + (filled ? Math.min(layer.height * 0.1, 18) : 0) + stroke);
  const height = layer.height - 2 * inset;
  const font = textFont(layer.font, layer.fontSize);
  context.font = font;
  const lines = layer.text.split("\n").flatMap((line) => wrapLine(line, width, (text) => context.measureText(text).width));
  const lineHeight = layer.fontSize * 1.15;
  let top = Infinity;
  let bottom = -Infinity;
  let inkLeft = 0;
  let inkRight = 0;
  for (const [index, line] of lines.entries()) {
    const {
      actualBoundingBoxAscent: ascent,
      actualBoundingBoxDescent: descent,
      actualBoundingBoxLeft: left,
      actualBoundingBoxRight: right,
      width: advance,
    } = context.measureText(line);
    if (ascent + descent <= 0) continue;
    const horizontalScale = advance > width ? width / advance : 1;
    inkLeft = Math.max(inkLeft, left * horizontalScale);
    inkRight = Math.max(inkRight, right * horizontalScale);
    const baseline = index * lineHeight;
    top = Math.min(top, baseline - ascent);
    bottom = Math.max(bottom, baseline + descent);
  }
  if (top === Infinity) return;
  let x = { left: padding, center: layer.width / 2, right: layer.width - padding }[layer.align];
  const freeSpace = Math.max(0, height - (bottom - top));
  const fraction = { top: 0, center: 0.5, bottom: 1 }[layer.verticalAlign ?? "center"];
  const firstBaseline = inset + fraction * freeSpace - top;
  if (stroke > 0 && inkLeft + inkRight <= width) x = clamp(x, padding + inkLeft, layer.width - padding - inkRight);
  const rows = lines.map((text, index) => ({ text, x, y: firstBaseline + index * lineHeight, width }));
  return { font, rows };
}

export function paintText(
  context: CanvasRenderingContext2D,
  layer: TextLayer,
  border: number,
  bubble?: BubbleLayout,
) {
  const stroke = layer.textStroke;
  const strokeWidth = stroke?.enabled && Number.isFinite(stroke.width) ? Math.max(0, stroke.width) : 0;
  context.fillStyle = layer.color;
  context.textAlign = layer.align;
  context.textBaseline = "alphabetic";
  const blocks = bubble && layer.kind === "bubble"
    ? bubbleLettering(context, layer, bubble, strokeWidth)
    : [plainLettering(context, layer, border, strokeWidth)];
  if (stroke && strokeWidth > 0) {
    context.strokeStyle = stroke.color;
    // The fill covers the inner half of the stroke.
    context.lineWidth = strokeWidth * 2;
    context.lineJoin = "round";
    context.setLineDash([]);
    for (const block of blocks) {
      if (!block) continue;
      context.font = block.font;
      block.rows.forEach(({ text, x, y, width }) => context.strokeText(text, x, y, width));
    }
  }
  for (const block of blocks) {
    if (!block) continue;
    context.font = block.font;
    block.rows.forEach(({ text, x, y, width }) => context.fillText(text, x, y, width));
  }
}
