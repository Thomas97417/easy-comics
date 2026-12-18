import { maxComicPages, maxComicTitleLength, maxSequenceHeight, webtoonWidth } from "@my-better-t-app/backend/comic-file";
import { rotatedBounds } from "./geometry";
import { layoutLayers } from "./layer-stack";
import { newPage, type Comic, type ComicPage, type LayerEntry, type ImagePlacement } from "./model";

type Block = { entry: LayerEntry; box: ImagePlacement; index: number };

function bounds(boxes: ImagePlacement[]) {
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  const width = Math.max(...boxes.map((b) => b.x + b.width)) - x;
  const height = Math.max(...boxes.map((b) => b.y + b.height)) - y;
  return { x, y, width, height };
}

// Chercher les gouttières qui traversent la rangée entière. Une bulle à cheval
// sur deux cases, ou un groupe commun, empêche de les séparer.
function split(blocks: Block[], axis: "x" | "y") {
  const runs: Block[][] = [];
  let end = -Infinity;
  for (const block of [...blocks].sort((a, b) => a.box[axis] - b.box[axis])) {
    if (block.box[axis] > end) runs.push([]);
    runs[runs.length - 1].push(block);
    end = Math.max(end, block.box[axis] + block.box[axis === "y" ? "height" : "width"]);
  }
  return runs;
}

function transform(entry: LayerEntry, scale: number, x: number, y: number): LayerEntry {
  if (entry.kind === "group") return { ...entry, layers: entry.layers.map((child) => transform(child, scale, x, y)) };
  const rect = (box: ImagePlacement) => ({
    x: box.x * scale, y: box.y * scale, width: box.width * scale, height: box.height * scale,
  });
  const result = { ...entry, ...rect(entry), x: entry.x * scale + x, y: entry.y * scale + y, border: entry.border * scale };
  if (result.kind === "image" || result.kind === "panel") {
    result.radius *= scale;
    if (result.kind === "image" && result.imagePlacement) result.imagePlacement = rect(result.imagePlacement);
  } else if (result.kind !== "effect") {
    result.fontSize *= scale;
    if (result.textStroke) result.textStroke = { ...result.textStroke, width: result.textStroke.width * scale };
  }
  return result;
}

function sequence(page: ComicPage, entries: LayerEntry[], crop?: ImagePlacement) {
  const box = crop ?? { x: 0, y: 0, width: page.width, height: page.height };
  const padding = crop ? 32 : 0;
  const scale = Math.min((webtoonWidth - padding * 2) / box.width, (maxSequenceHeight - padding * 2) / box.height);
  const height = Math.ceil(box.height * scale + padding * 2);
  const x = (webtoonWidth - box.width * scale) / 2 - box.x * scale;
  const y = padding - box.y * scale;
  return {
    ...newPage(page.name, { width: webtoonWidth, height: Math.min(maxSequenceHeight, height) }),
    background: page.background, gapAfter: 160,
    layers: entries.map((entry) => transform(entry, scale, x, y)),
  };
}

function adaptPage(page: ComicPage, rtl: boolean, available: number) {
  const blocks = page.layers.map((entry, index) => ({
    entry, index, box: bounds(layoutLayers([entry]).map(rotatedBounds)),
  }));
  const whole = () => [sequence(page, page.layers)];
  if (available < 2 || blocks.some(({ box }) => !Number.isFinite(box.width))) return whole();
  const cases = split(blocks, "y").flatMap((row) => {
    const columns = split(row, "x");
    return rtl ? columns.reverse() : columns;
  });
  if (cases.length < 2 || cases.length > available) return whole();
  return cases.map((part, index) => {
    const crop = bounds(part.map((item) => item.box));
    const layers = part.sort((a, b) => a.index - b.index).map((item) => item.entry);
    return { ...sequence(page, layers, crop), name: `${page.name} · ${index + 1}` };
  });
}

export function adaptWebtoon(comic: Comic, order: "ltr" | "rtl" | "whole"): Comic {
  const pages: ComicPage[] = [];
  comic.pages.forEach((page, index) => {
    const capacity = maxComicPages - pages.length - (comic.pages.length - index - 1);
    pages.push(...adaptPage(page, order === "rtl", order === "whole" ? 1 : capacity));
  });
  pages[pages.length - 1].gapAfter = 0;
  const suffix = " · Webtoon";
  return { title: comic.title.slice(0, maxComicTitleLength - suffix.length) + suffix, webtoon: true, pages };
}
