import { maxComicPages, maxComicTitleLength, maxSequenceHeight, webtoonWidth } from "@my-better-t-app/backend/comic-file";
import { rotatedBounds, unionBounds } from "./geometry";
import { layoutLayers } from "./layer-stack";
import { transformLayerEntry } from "./layer-transform";
import { newPage, type Comic, type ComicPage, type LayerEntry, type ImagePlacement } from "./model";

type Block = { entry: LayerEntry; box: ImagePlacement; index: number };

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
    layers: entries.map((entry) => transformLayerEntry(entry, scale, x, y)),
  };
}

function adaptPage(page: ComicPage, rtl: boolean, available: number) {
  const blocks = page.layers.map((entry, index) => ({
    entry, index, box: unionBounds(layoutLayers([entry]).map(rotatedBounds)),
  }));
  const whole = () => [sequence(page, page.layers)];
  if (available < 2 || blocks.some(({ box }) => !Number.isFinite(box.width))) return whole();
  const cases = split(blocks, "y").flatMap((row) => {
    const columns = split(row, "x");
    return rtl ? columns.reverse() : columns;
  });
  if (cases.length < 2 || cases.length > available) return whole();
  return cases.map((part, index) => {
    const crop = unionBounds(part.map((item) => item.box));
    const layers = part.sort((a, b) => a.index - b.index).map((item) => item.entry);
    return { ...sequence(page, layers, crop), name: `${page.name} · ${index + 1}` };
  });
}

export function adaptWebtoon(comic: Comic, order: "ltr" | "rtl" | "whole"): Comic {
  const pages: ComicPage[] = [];
  const firstSequence = new Map<string, string>();
  comic.pages.forEach((page, index) => {
    const capacity = maxComicPages - pages.length - (comic.pages.length - index - 1);
    const parts: ComicPage[] = adaptPage(page, order === "rtl", order === "whole" ? 1 : capacity);
    if (page.scene) parts[0].scene = page.scene;
    firstSequence.set(page.id, parts[0].id);
    pages.push(...parts);
  });
  pages[pages.length - 1].gapAfter = 0;
  const suffix = " · Webtoon";
  const plot = comic.plot && { ...comic.plot, beats: comic.plot.beats.map(beat =>
    beat.pageId ? { ...beat, pageId: firstSequence.get(beat.pageId) } : beat) };
  return { title: comic.title.slice(0, maxComicTitleLength - suffix.length) + suffix,
    scenario: comic.scenario, plot, seriesPlot: comic.seriesPlot, webtoon: true, pages };
}
