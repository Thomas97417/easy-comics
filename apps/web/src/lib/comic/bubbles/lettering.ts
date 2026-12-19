import { textFont } from "../fonts";
import { clamp } from "../geometry";
import type { BubbleLayer } from "../model";
import { outlineRelief } from "./body-outline";
import { splitDialogue } from "./double";
import { doubleLobes, lobeJunction, lobeOrder } from "./double-geometry";
import type { BubbleBounds, BubbleLayout } from "./layout";
import { balanceLines, dialogueWords, measureWords } from "./line-breaks";
import { mangaTextArea } from "./manga-lettering";

function textArea({ style, box, radius, border }: BubbleLayout, stroke: number, lobe?: BubbleBounds) {
  // For clouds and bursts the safe ellipse touches the valleys between lobes.
  const scale = style.shape === "manga" ? 1 - style.relief * 0.0012 : 1 - outlineRelief(style);
  const rx = box.width * scale / 2;
  const ry = box.height * scale / 2;
  const ellipse = style.shape !== "rectangle" && style.shape !== "rounded";
  const corner = style.shape === "rounded" ? radius : 0;
  const curveX = lobe ? lobe.width / 2 : ellipse ? rx : corner;
  const curveY = lobe ? lobe.height / 2 : ellipse ? ry : corner;
  const inset = stroke + border * (style.outline === "pencil" ? 0.9 : 0.5);
  const padding = Math.min(18, rx * 0.12, ry * 0.22);
  const height = Math.max(1, 2 * (ry - inset - padding));
  function widthAt(distance: number) {
    // Check both outer corners of the line's ink, including the text stroke.
    const dy = distance + inset - (ry - curveY);
    const t = curveY > 0 ? clamp(dy / curveY, 0, 1) : 0;
    const cut = curveX * (1 - Math.sqrt(1 - t * t));
    return Math.max(1, 2 * (rx - cut - inset - padding));
  }
  const shift = style.shape === "manga" ? style.relief * 0.00025 : 0;
  return { height, widthAt, cx: box.x + box.width / 2, cy: box.y + box.height * (0.5 - shift) };
}

export function bubbleLettering(
  context: CanvasRenderingContext2D,
  layer: BubbleLayer,
  layout: BubbleLayout,
  stroke: number,
) {
  context.textAlign = "left";
  if (layout.style.shape === "manga" && layout.style.mangaPoints) {
    return [fitBlock(context, layer, mangaTextArea(layout, stroke), stroke)];
  }
  if (layout.style.shape !== "double") return [fitBlock(context, layer, textArea(layout, stroke), stroke)];

  const lobes = doubleLobes(layout.box, layout.style);
  const { vertical, reversed } = lobeOrder(lobes);
  const axis = vertical ? "y" : "x";
  const sizeKey = vertical ? "height" : "width";
  const split = lobeJunction(lobes)[axis];
  const blocks = splitDialogue(layer.text, layer.dialogueBreak).map((text, index) => {
    const lobe = lobes[index];
    const box = { ...lobe };
    // Clip only the shared side, keeping each reply inside its own ellipse.
    if ((index === 0) === reversed) {
      box[sizeKey] -= split - box[axis];
      box[axis] = split;
    } else box[sizeKey] = split - box[axis];
    return { text, area: textArea({ ...layout, box }, stroke, lobe) };
  });
  const measure = ({ text, area }: typeof blocks[number], fontSize: number) =>
    fitBlock(context, { ...layer, text, fontSize }, area, stroke);
  const fitted = blocks.map((block, i) => measure(block, i === 0 ? layer.fontSize : layer.secondFontSize ?? layer.fontSize));
  if (layer.secondFontSize !== undefined) return fitted;

  // In shared mode keep the largest size that fits both replies.
  const size = Math.min(...fitted.map(block => block.size));
  return fitted.map((block, i) => block.size === size ? block : measure(blocks[i], size));
}

function fitBlock(context: CanvasRenderingContext2D, layer: BubbleLayer, area: ReturnType<typeof textArea>, stroke: number) {
  const { height, widthAt, cx, cy } = area;
  const words = dialogueWords(layer.text);
  const paragraphs = words.filter((word) => word.last).length;
  const vertical = { top: 0, center: 0.5, bottom: 1 }[layer.verticalAlign ?? "center"];
  const horizontal = { left: 0, center: 0.5, right: 1 }[layer.align];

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
      return { font, rows, size };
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
  context.font = font;
  const width = widthAt(height / 2);
  const rows = layer.text.split(/\r?\n/).map((text, index) => ({
    text, width, x: cx - width / 2 + horizontal * Math.max(0, width - context.measureText(text).width),
    y: cy - height / 2 + step * (index + 0.5) + size * 0.3,
  }));
  return { font, rows, size };
}
