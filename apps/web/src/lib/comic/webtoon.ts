import { maxComicPages, maxSequenceHeight, webtoonWidth } from "@my-better-t-app/backend/comic-file";
import { coverHeight, maximumCoverOffset } from "@my-better-t-app/backend/page-settings";
import { clamp, rotatedBounds } from "./geometry";
import { loadImage } from "./images";
import { canMoveEntry, layoutLayers, layerLocations, mapLayers, panelFrame } from "./layer-stack";
import { fillFrame, layerBase, newPage, newPanel, type Comic, type ComicPage, type LayerEntry } from "./model";

export const sequenceTemplates = [
  { id: "scene", name: "Pleine largeur" },
  { id: "dialogue", name: "Dialogue alterné" },
  { id: "action", name: "Action rapide" },
  { id: "reveal", name: "Révélation" },
] as const;
export type SequenceTemplate = typeof sequenceTemplates[number]["id"];

export function sequencePanels(page: ComicPage, template: SequenceTemplate) {
  const panel = (x: number, y: number, width: number, height: number) => ({
    ...newPanel(page, {
      x, width, y: Math.round(y * page.height), height: Math.round(height * page.height),
    }),
    border: 0,
  });
  switch (template) {
    case "scene": return [panel(0, 0, page.width, 1)];
    case "dialogue": return [panel(60, 0.04, 780, 0.37), panel(240, 0.56, 780, 0.4)];
    case "action": return [0, 0.34, 0.68].map((y) => panel(40, y, 1000, 0.32));
    case "reveal": return [panel(180, 0, 720, 0.2), panel(0, 0.6, page.width, 0.4)];
  }
}

export function newSequence(index: number, template?: SequenceTemplate) {
  const page = newPage(`Séquence ${index + 1}`, {
    width: webtoonWidth, height: template === "reveal" ? 3000 : 1920,
  });
  if (template) page.layers = sequencePanels(page, template);
  return page;
}

export function blankComic(webtoon?: boolean): Comic {
  return webtoon
    ? { title: "Sans titre", webtoon: true, pages: [newSequence(0)] }
    : { title: "Sans titre", pages: [newPage("Page 1")] };
}

export function extendSequence(page: ComicPage) {
  let height = page.height;
  for (const layer of layoutLayers(page.layers)) {
    if (layer.hidden) continue;
    const rect = rotatedBounds(layer);
    height = Math.max(height, Math.ceil(rect.y + rect.height));
  }
  return height === page.height ? page : { ...page, height: Math.min(maxSequenceHeight, height) };
}

export function spaceBefore(page: ComicPage, y: number, distance: number) {
  if (!distance || page.height + distance > maxSequenceHeight || y + distance < 0) return page;
  const shift = new Set<string>();
  const panels = new Map<string, boolean>();
  for (const { entry, ancestors } of layerLocations(page.layers)) {
    const parent = ancestors.find(a => a.panel);
    if (entry.kind === "group") {
      const frame = panelFrame(entry);
      if (frame) panels.set(entry.id, frame.y >= y && canMoveEntry(entry));
    } else if (!entry.locked && (parent ? panels.get(parent.id) : entry.y >= y)) {
      shift.add(entry.id);
    }
  }
  const layers = mapLayers(page.layers, layer => shift.has(layer.id) ? { ...layer, y: layer.y + distance } : layer);
  return layers === page.layers ? page : { ...page, layers, height: page.height + Math.max(0, distance) };
}

// Les recadrages partagent le fichier original, même dans l'archive du projet.
export function splitArtwork(file: File, width: number, height: number, remaining: number) {
  const total = Math.max(1, Math.round(height * webtoonWidth / width));
  const count = Math.ceil(total / maxSequenceHeight);
  if (!Number.isFinite(count) || count > remaining) throw new Error("Un chapitre peut contenir jusqu’à 100 séquences.");
  const name = file.name.replace(/\.[^.]+$/, "") || "Image";
  return Array.from({ length: count }, (_, index) => {
    const top = Math.round(index * total / count);
    const height = Math.round((index + 1) * total / count) - top;
    const page = newPage(count === 1 ? name : `${name} · ${index + 1}`, { width: webtoonWidth, height });
    const panel = newPanel(page, { x: 0, y: 0, width: webtoonWidth, height });
    page.layers = [{
      ...fillFrame(panel, file), name, border: 0,
      imagePlacement: { x: 0, y: -top, width: webtoonWidth, height: total },
    }];
    return page;
  });
}

export async function importSequences(files: File[]) {
  const pages: ComicPage[] = [];
  for (const file of files.slice().sort((a, b) => a.name.localeCompare(b.name, "fr", { numeric: true }))) {
    const image = await loadImage(file);
    pages.push(...splitArtwork(file, image.naturalWidth, image.naturalHeight, maxComicPages - pages.length));
  }
  return pages;
}

export function coverPage(comic: Comic) {
  if (!comic.webtoon) return comic.pages[0];
  const page = comic.pages.find((p) => p.id === comic.coverPageId) ?? comic.pages[0];
  const height = coverHeight(page.width);
  const offset = clamp(page.coverOffset ?? 0, 0, maximumCoverOffset(page));
  const layers: LayerEntry[] = [];
  let y = -offset;
  // Une séquence courte peut n’être qu’un titre. Compléter le cadre avec la suite
  // de la bande, sans laisser apparaître les parties hors cadre des calques.
  for (const part of comic.pages.slice(comic.pages.indexOf(page))) {
    if (y >= height) break;
    const clip = { x: 0, y, width: part.width, height: part.height };
    if (part !== page) {
      layers.push({
        ...layerBase("Fond", { ...clip, height: height - y }, part.id),
        kind: "panel", radius: 0, fill: part.background,
      });
    }
    const offset = (layer: LayerEntry): LayerEntry & { clip?: typeof clip } => layer.kind === "group"
      ? { ...layer, layers: layer.layers.map(offset) }
      : { ...layer, y: layer.y + y, clip };
    layers.push(...part.layers.map(offset));
    y += part.height + (part.gapAfter ?? 0);
  }
  return { ...page, height, gapAfter: 0, layers };
}
