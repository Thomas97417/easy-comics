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

export function paintText(context: CanvasRenderingContext2D, layer: TextLayer, height: number) {
  const padding = layer.fill === "transparent" ? 0 : Math.min(layer.width * 0.1, 18);
  const width = Math.max(1, layer.width - padding * 2);
  context.font = textFont(layer);
  context.fillStyle = layer.color;
  context.textAlign = layer.align;
  context.textBaseline = "middle";
  const x = { left: padding, center: layer.width / 2, right: layer.width - padding }[layer.align];
  const lines = layer.text.split("\n").flatMap((line) => wrapLine(context, line, width));
  const lineHeight = layer.fontSize * 1.15;
  const top = Math.max(layer.fontSize / 2, (height - (lines.length - 1) * lineHeight) / 2);
  lines.forEach((line, index) => context.fillText(line, x, top + index * lineHeight, width));
}
