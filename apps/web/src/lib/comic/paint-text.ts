import { textFont } from "./fonts";
import { clamp } from "./geometry";
import type { Geometry, TextLayer } from "./model";

export function shouldFitText(layer: TextLayer) {
  return layer.kind === "bubble" && (!!layer.bubbleStyle || layer.textStroke?.enabled === true);
}

function wrapLine(context: CanvasRenderingContext2D, line: string, width: number) {
  if (context.measureText(line).width <= width) return [line];
  const lines: string[] = [];
  let current = "";
  for (const word of line.trim().split(/\s+/)) {
    const next = current ? `${current} ${word}` : word;
    if (current && context.measureText(next).width > width) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  return [...lines, current];
}

function measureText(
  context: CanvasRenderingContext2D,
  layer: TextLayer,
  paragraphs: string[],
  width: number,
  size: number,
) {
  const font = textFont(layer.font, size);
  context.font = font;
  const lines = paragraphs.flatMap((line) => wrapLine(context, line, width));
  const lineHeight = size * 1.15;
  let top = Infinity;
  let bottom = -Infinity;
  let widest = 0;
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
    widest = Math.max(widest, advance);
    if (ascent + descent <= 0) continue;
    const horizontalScale = advance > width ? width / advance : 1;
    inkLeft = Math.max(inkLeft, left * horizontalScale);
    inkRight = Math.max(inkRight, right * horizontalScale);
    const baseline = index * lineHeight;
    top = Math.min(top, baseline - ascent);
    bottom = Math.max(bottom, baseline + descent);
  }
  return { font, lines, lineHeight, top, height: bottom - top, width: widest, inkLeft, inkRight };
}

export function paintText(
  context: CanvasRenderingContext2D,
  layer: TextLayer,
  border: number,
  bounds: Omit<Geometry, "rotation"> = { x: 0, y: 0, width: layer.width, height: layer.height },
) {
  const stroke = layer.textStroke;
  const strokeWidth = stroke?.enabled && Number.isFinite(stroke.width) ? Math.max(0, stroke.width) : 0;
  const filled = layer.fill !== "transparent";
  const fillPadding = filled ? Math.min(bounds.width * 0.1, 18) : 0;
  const padding = Math.min(
    bounds.width / 2,
    fillPadding + (strokeWidth > 0 ? border + strokeWidth : 0),
  );
  const width = Math.max(1, bounds.width - padding * 2);
  const inset = Math.min(
    bounds.height / 2,
    border + (filled ? Math.min(bounds.height * 0.1, 18) : 0) + strokeWidth,
  );
  const height = bounds.height - 2 * inset;
  const paragraphs = layer.text.split("\n");
  context.fillStyle = layer.color;
  context.textAlign = layer.align;
  context.textBaseline = "alphabetic";
  function measure(size: number) {
    return measureText(context, layer, paragraphs, width, size);
  }
  function fits(layout: ReturnType<typeof measureText>) {
    return layout.height <= height && layout.width <= width &&
      (strokeWidth === 0 || layout.inkLeft + layout.inkRight <= width);
  }
  let layout = measure(layer.fontSize);
  if (layout.top === Infinity) return;

  if (shouldFitText(layer) && !fits(layout)) {
    let min = Math.min(6, layer.fontSize);
    let max = Math.floor(layer.fontSize - 1);
    layout = measure(min);
    while (min < max) {
      const size = Math.ceil((min + max) / 2);
      const candidate = measure(size);
      if (fits(candidate)) {
        layout = candidate;
        min = size;
      } else {
        max = size - 1;
      }
    }
  }

  context.font = layout.font;
  let x = bounds.x + { left: padding, center: bounds.width / 2, right: bounds.width - padding }[layer.align];
  const freeSpace = Math.max(0, height - layout.height);
  const fraction = { top: 0, center: 0.5, bottom: 1 }[layer.verticalAlign ?? "center"];
  const firstBaseline = bounds.y + inset + fraction * freeSpace - layout.top;
  const baseline = (index: number) => firstBaseline + index * layout.lineHeight;
  if (stroke && strokeWidth > 0) {
    const minX = bounds.x + padding + layout.inkLeft;
    const maxX = bounds.x + bounds.width - padding - layout.inkRight;
    if (minX <= maxX) x = clamp(x, minX, maxX);
    context.strokeStyle = stroke.color;
    // The fill covers the inner half of the stroke.
    context.lineWidth = strokeWidth * 2;
    context.lineJoin = "round";
    context.setLineDash([]);
    layout.lines.forEach((line, index) => context.strokeText(line, x, baseline(index), width));
  }
  layout.lines.forEach((line, index) => context.fillText(line, x, baseline(index), width));
}
