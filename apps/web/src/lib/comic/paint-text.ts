import type { TextLayer } from "./model";

export const comicFonts = {
  display: {
    name: "Titre condensé",
    weight: "italic 900",
    family: '"Barlow Condensed", sans-serif',
  },
  body: { name: "Sans-serif", weight: "700", family: '"Inter Variable", sans-serif' },
  caption: { name: "Monospace", weight: "700", family: "monospace" },
};

export function textFont(layer: TextLayer) {
  const { weight, family } = comicFonts[layer.font];
  return `${weight} ${layer.fontSize}px ${family}`;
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

export function paintText(
  context: CanvasRenderingContext2D,
  layer: TextLayer,
  height: number,
  border: number,
) {
  const filled = layer.fill !== "transparent";
  const padding = filled ? Math.min(layer.width * 0.1, 18) : 0;
  const width = Math.max(1, layer.width - padding * 2);
  context.font = textFont(layer);
  context.fillStyle = layer.color;
  context.textAlign = layer.align;
  context.textBaseline = "alphabetic";
  const x = { left: padding, center: layer.width / 2, right: layer.width - padding }[layer.align];
  const lines = layer.text.split("\n").flatMap((line) => wrapLine(context, line, width));
  const lineHeight = layer.fontSize * 1.15;
  let top = Infinity;
  let bottom = -Infinity;
  for (const [index, line] of lines.entries()) {
    const { actualBoundingBoxAscent: ascent, actualBoundingBoxDescent: descent } =
      context.measureText(line);
    if (ascent + descent <= 0) continue;
    const baseline = index * lineHeight;
    top = Math.min(top, baseline - ascent);
    bottom = Math.max(bottom, baseline + descent);
  }
  if (top === Infinity) return;

  const inset = Math.min(height / 2, border + (filled ? Math.min(height * 0.1, 18) : 0));
  const freeSpace = Math.max(0, height - 2 * inset - (bottom - top));
  const fraction = { top: 0, center: 0.5, bottom: 1 }[layer.verticalAlign ?? "center"];
  const firstBaseline = inset + fraction * freeSpace - top;
  lines.forEach((line, index) => context.fillText(line, x, firstBaseline + index * lineHeight, width));
}
