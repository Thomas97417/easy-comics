import { rotate, rotatedBounds } from "../../geometry";
import { flattenLayers, layerLocations, mapLayers, panelFrame } from "../../layer-stack";
import type { ComicPage, FrameLayer, Layer, TextLayer } from "../../model";
import { paintLayer, paintPage } from "../../paint";
import { outline, positionLayer } from "../../panels/paint";
import { fitLettering, light, type Ink, type Surface } from "./placement";

function surface2d(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Aperçu indisponible");
  return ctx;
}

function guide(page: ComicPage, letters: Set<string>) {
  const scale = Math.min(1, 800 / Math.max(page.width, page.height));
  const width = Math.max(1, Math.round(page.width * scale)), height = Math.max(1, Math.round(page.height * scale));
  const ctx = surface2d(width, height);
  const layers = mapLayers(page.layers, layer => letters.has(layer.id) ? { ...layer, hidden: true } : layer);
  paintPage(ctx.canvas, { ...page, layers });
  return {
    ctx, width, height, scaleX: width / page.width, scaleY: height / page.height,
    occupied: new Uint8Array(width * height), background: ctx.getImageData(0, 0, width, height).data,
  };
}

function panelMask(s: ReturnType<typeof guide>, frames: FrameLayer[]) {
  if (!frames.length) return;
  const { ctx } = s;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, s.width, s.height);
  for (const frame of frames) {
    ctx.setTransform(s.scaleX, 0, 0, s.scaleY, 0, 0);
    positionLayer(ctx, frame);
    ctx.clip(outline(frame, Math.min(frame.border, frame.width / 4, frame.height / 4) / 2));
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillRect(0, 0, s.width, s.height);
  ctx.restore();
  return ctx.getImageData(0, 0, s.width, s.height).data;
}

// Repaint the actual glyphs, contour, shadow and speech balloon on transparency.
// Cropping this test image to the page would hide precisely the lost pixels.
export function inkSamples(s: Surface, layer: TextLayer): Ink {
  const pad = layer.kind === "bubble" ? Math.max(layer.width, layer.height) : 6;
  const box = rotatedBounds(layer);
  const width = Math.min(1200, Math.ceil((box.width + pad * 2) * s.scaleX));
  const height = Math.min(1200, Math.ceil((box.height + pad * 2) * s.scaleY));
  const ctx = surface2d(width, height);
  ctx.translate(width / 2, height / 2);
  ctx.scale(s.scaleX, s.scaleY);
  paintLayer(ctx, { ...layer, x: -layer.width / 2, y: -layer.height / 2 });
  const data = ctx.getImageData(0, 0, width, height).data;
  const ink: Ink = [];
  const step = Math.max(1, Math.floor(Math.sqrt(width * height / 12000)));
  for (let y = 0; y < height; y += step) for (let x = 0; x < width; x += step) {
    const index = (y * width + x) * 4;
    if (data[index + 3] < 30) continue;
    ink.push({ x: x + .5 - width / 2, y: y + .5 - height / 2, light: light(data, index) });
  }
  return ink;
}

function reserveInk(s: Surface, layer: TextLayer) {
  const centerX = (layer.x + layer.width / 2) * s.scaleX;
  const centerY = (layer.y + layer.height / 2) * s.scaleY;
  const radius = Math.max(2, Math.ceil(4 * s.scaleX));
  for (const point of inkSamples(s, layer)) {
    const x = Math.floor(centerX + point.x), y = Math.floor(centerY + point.y);
    if (x < 0 || y < 0 || x >= s.width || y >= s.height) continue;
    for (let row = Math.max(0, y - radius); row <= Math.min(y + radius, s.height - 1); row++) {
      s.occupied.fill(2, row * s.width + Math.max(0, x - radius), row * s.width + Math.min(s.width, x + radius + 1));
    }
  }
}

function reserve(s: Surface, layer: Layer) {
  const box = rotatedBounds(layer);
  let rank = 2;
  if (layer.kind === "effect") {
    const { pattern, centerX, centerY } = layer.effect;
    if (pattern !== "focus" && pattern !== "burst") return;
    const delta = rotate({
      x: (centerX / 100 - .5) * layer.width * (layer.flipX ? -1 : 1),
      y: (centerY / 100 - .5) * layer.height * (layer.flipY ? -1 : 1),
    }, layer.rotation);
    box.width = box.height = Math.min(layer.width, layer.height) * .24;
    box.x = layer.x + layer.width / 2 + delta.x - box.width / 2;
    box.y = layer.y + layer.height / 2 + delta.y - box.height / 2;
    rank = 1;
  }
  const left = Math.max(0, Math.floor((box.x - 4) * s.scaleX));
  const right = Math.min(s.width, Math.ceil((box.x + box.width + 4) * s.scaleX));
  const bottom = Math.min(s.height, Math.ceil((box.y + box.height + 4) * s.scaleY));
  for (let y = Math.max(0, Math.floor((box.y - 4) * s.scaleY)); y < bottom; y++) {
    for (let x = left; x < right; x++) {
      const i = y * s.width + x;
      s.occupied[i] = Math.max(s.occupied[i], rank);
    }
  }
}

export type RenderReview = { checked: number; adjusted: string[]; warnings: string[]; layerIds?: string[] };

export function checkPage(page: ComicPage, added: Set<string>) {
  const report: RenderReview = { checked: 0, adjusted: [], warnings: [] };
  const labels = new Map<string, TextLayer>();
  const layers = flattenLayers(page.layers).filter(layer => !layer.hidden && layer.opacity > 0);
  for (const layer of layers) {
    if ("text" in layer && !layer.locked && added.has(layer.id)) labels.set(layer.id, layer);
  }
  if (!labels.size) return { page, report };
  const s = guide(page, new Set(labels.keys()));
  for (const layer of layers) {
    if (layer.kind === "effect" || ("text" in layer && !labels.has(layer.id))) reserve(s, layer);
  }
  for (const { entry, ancestors } of layerLocations(page.layers)) {
    const label = labels.get(entry.id);
    if (!label) continue;
    const panels = ancestors.flatMap(group => panelFrame(group) ?? []);
    if (panels.some(panel => panel.hidden)) continue;
    const frames = label.overflow && panelFrame(ancestors.at(-1)) ? panels.slice(0, -1) : panels;
    const surface = { ...s, mask: panelMask(s, frames) };
    const fit = fitLettering(label, panels.at(-1), surface, candidate => inkSamples(s, candidate));
    report.checked++;
    if (fit.reason || fit.problem) (report.layerIds ??= []).push(label.id);
    const name = label.text.slice(0, 30);
    if (fit.reason) report.adjusted.push(`« ${name} » (${fit.reason})`);
    if (fit.problem) report.warnings.push(`« ${name} » (${fit.problem})`);
    labels.set(label.id, fit.layer);
    reserveInk(s, fit.layer);
  }
  const corrected = report.adjusted.length
    ? { ...page, layers: mapLayers(page.layers, layer => labels.get(layer.id) ?? layer) }
    : page;
  return { page: corrected, report };
}
