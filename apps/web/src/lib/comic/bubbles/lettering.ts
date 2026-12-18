import { textFont } from "../fonts";
import { clamp } from "../geometry";
import type { BubbleLayer } from "../model";
import { outlineRelief } from "./body-outline";
import type { BubbleLayout } from "./layout";
import { balanceLines, dialogueWords, measureWords } from "./line-breaks";

function textArea({ style, box, radius, border }: BubbleLayout, stroke: number) {
  // For clouds and bursts the safe ellipse touches the valleys between lobes.
  const scale = 1 - outlineRelief(style);
  const rx = box.width * scale / 2;
  const ry = box.height * scale / 2;
  const ellipse = style.shape !== "rectangle" && style.shape !== "rounded";
  const corner = style.shape === "rounded" ? radius : 0;
  const curveX = ellipse ? rx : corner;
  const curveY = ellipse ? ry : corner;
  const inset = stroke + border / 2;
  const padding = Math.min(18, rx * 0.12, ry * 0.22);
  const height = Math.max(1, 2 * (ry - inset - padding));
  function widthAt(distance: number) {
    // Check both outer corners of the line's ink, including the text stroke.
    const dy = distance + inset - (ry - curveY);
    const t = curveY > 0 ? clamp(dy / curveY, 0, 1) : 0;
    const cut = curveX * (1 - Math.sqrt(1 - t * t));
    return Math.max(1, 2 * (rx - cut - inset - padding));
  }
  return { height, widthAt, cx: box.x + box.width / 2, cy: box.y + box.height / 2 };
}

export function bubbleLettering(
  context: CanvasRenderingContext2D,
  layer: BubbleLayer,
  layout: BubbleLayout,
  stroke: number,
) {
  const { height, widthAt, cx, cy } = textArea(layout, stroke);
  const words = dialogueWords(layer.text);
  const paragraphs = words.filter((word) => word.last).length;
  const vertical = { top: 0, center: 0.5, bottom: 1 }[layer.verticalAlign ?? "center"];
  const horizontal = { left: 0, center: 0.5, right: 1 }[layer.align];
  context.textAlign = "left";

  function fit(size: number) {
    const font = textFont(layer.font, size);
    context.font = font;
    const sample = context.measureText(layer.text);
    const ascent = sample.actualBoundingBoxAscent;
    const descent = sample.actualBoundingBoxDescent;
    const inkHeight = ascent + descent;
    const step = Math.max(size * 1.1, inkHeight + 2 * stroke + size * 0.08);
    const maxRows = Math.min(words.length, 1 + Math.floor((height - inkHeight) / step));
    if (maxRows < paragraphs) return;
    const measure = measureWords(words, context);
    for (let count = paragraphs; count <= maxRows; count++) {
      const total = measure(0, words.length, count);
      if (total > widthAt(0) * count) continue;
      const block = inkHeight + step * (count - 1);
      const top = (height - block) * vertical - height / 2;
      const widths = Array.from({ length: count }, (_, index) => {
        const y = top + index * step;
        return widthAt(Math.max(Math.abs(y), Math.abs(y + inkHeight)));
      });
      if (total > widths.reduce((a, b) => a + b, 0)) continue;
      const lines = balanceLines(words, widths, measure);
      if (!lines) continue;
      const metrics = lines.map((line) => context.measureText(line));
      if (metrics.some((m, i) => m.actualBoundingBoxLeft + m.actualBoundingBoxRight > widths[i])) continue;
      // Centre the visible ink, even if accents or descenders only occur on inner lines.
      const first = metrics[0].actualBoundingBoxAscent;
      const last = metrics[count - 1].actualBoundingBoxDescent;
      const shift = (first - ascent) * (1 - vertical) + (descent - last) * vertical;
      const rows = lines.map((text, index) => {
        const { actualBoundingBoxLeft: left, actualBoundingBoxRight: right } = metrics[index];
        const width = widths[index];
        const x = cx - width / 2 + left + horizontal * (width - left - right);
        return { text, x, y: cy + top + ascent + index * step + shift, width };
      });
      return { font, rows };
    }
  }

  const full = fit(layer.fontSize);
  if (full) return full;
  let low = 1;
  let high = Math.ceil(layer.fontSize) - 1;
  let best;
  while (low <= high) {
    const size = Math.floor((low + high) / 2);
    const candidate = fit(size);
    if (candidate) {
      best = candidate;
      low = size + 1;
    } else high = size - 1;
  }
  if (best) return best;

  // Even a single unbreakable string can exceed the bubble at one pixel.
  // In that last resort let Canvas condense each explicit line to fit.
  const step = height / paragraphs;
  const size = Math.min(layer.fontSize, Math.max(1, Math.min(6, step / 1.15)));
  const font = textFont(layer.font, size);
  context.textAlign = layer.align;
  const width = widthAt(height / 2);
  const x = cx + (horizontal - 0.5) * width;
  const rows = layer.text.split(/\r?\n/).map((text, index) => ({
    text, width, x, y: cy - height / 2 + step * (index + 0.5) + size * 0.3,
  }));
  return { font, rows };
}
