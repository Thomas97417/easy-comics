import type { Geometry, TextLayer } from "./model";

export const comicFonts = {
  display: {
    name: "Titre condensé",
    weight: "italic 900",
    family: '"Barlow Condensed", sans-serif',
  },
  body: { name: "Sans-serif", weight: "700", family: '"Inter Variable", sans-serif' },
  caption: { name: "Monospace", weight: "700", family: "monospace" },
};

export function textFont(layer: TextLayer, size = layer.fontSize) {
  const { weight, family } = comicFonts[layer.font];
  return `${weight} ${size}px ${family}`;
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
  const font = textFont(layer, size);
  context.font = font;
  const lines = paragraphs.flatMap((line) => wrapLine(context, line, width));
  const lineHeight = size * 1.15;
  let top = Infinity;
  let bottom = -Infinity;
  let widest = 0;
  for (const [index, line] of lines.entries()) {
    const {
      actualBoundingBoxAscent: ascent,
      actualBoundingBoxDescent: descent,
      width: advance,
    } = context.measureText(line);
    widest = Math.max(widest, advance);
    if (ascent + descent <= 0) continue;
    const baseline = index * lineHeight;
    top = Math.min(top, baseline - ascent);
    bottom = Math.max(bottom, baseline + descent);
  }
  return { font, lines, lineHeight, top, height: bottom - top, width: widest };
}

export function paintText(
  context: CanvasRenderingContext2D,
  layer: TextLayer,
  border: number,
  bounds: Omit<Geometry, "rotation"> = { x: 0, y: 0, width: layer.width, height: layer.height },
  fit = false,
) {
  const filled = layer.fill !== "transparent";
  const padding = filled ? Math.min(bounds.width * 0.1, 18) : 0;
  const width = Math.max(1, bounds.width - padding * 2);
  const inset = Math.min(bounds.height / 2, border + (filled ? Math.min(bounds.height * 0.1, 18) : 0));
  const height = bounds.height - 2 * inset;
  const paragraphs = layer.text.split("\n");
  context.fillStyle = layer.color;
  context.textAlign = layer.align;
  context.textBaseline = "alphabetic";
  function measure(size: number) {
    return measureText(context, layer, paragraphs, width, size);
  }
  let layout = measure(layer.fontSize);
  if (layout.top === Infinity) return;

  if (fit && (layout.width > width || layout.height > height)) {
    let min = Math.min(6, layer.fontSize);
    let max = Math.floor(layer.fontSize - 1);
    layout = measure(min);
    while (min < max) {
      const size = Math.ceil((min + max) / 2);
      const candidate = measure(size);
      if (candidate.height <= height && candidate.width <= width) {
        layout = candidate;
        min = size;
      } else {
        max = size - 1;
      }
    }
  }

  context.font = layout.font;
  const x = bounds.x + { left: padding, center: bounds.width / 2, right: bounds.width - padding }[layer.align];
  const freeSpace = Math.max(0, height - layout.height);
  const fraction = { top: 0, center: 0.5, bottom: 1 }[layer.verticalAlign ?? "center"];
  const firstBaseline = bounds.y + inset + fraction * freeSpace - layout.top;
  layout.lines.forEach((line, index) => context.fillText(line, x, firstBaseline + index * layout.lineHeight, width));
}
