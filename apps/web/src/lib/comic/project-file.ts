import {
  comicFileType,
  inspectComicFile,
  maxComicFileSize,
  maxComicPages,
  maxComicTitleLength,
  maxManifestSize,
} from "@my-better-t-app/backend/comic-file";
import type { Comic, ComicPage, ImageLayer, LayerEntry, LayerGroup } from "./model";
import { plotSchema } from "@my-better-t-app/backend/story-plan";

type StoredLayer =
  | Exclude<LayerEntry, ImageLayer | LayerGroup>
  | (Omit<ImageLayer, "source"> & { source: string | number })
  | (Omit<LayerGroup, "layers"> & { layers: StoredLayer[] });

type StoredPage = Omit<ComicPage, "layers"> & { layers: StoredLayer[] };

export function encodeComicFile(comic: Comic) {
  return encodeComicArchive(comic).file;
}

export function encodeComicArchive(comic: Comic) {
  if (!comic.title.trim() || comic.title.trim().length > maxComicTitleLength) {
    throw new Error("Donnez au projet un titre de 1 à 120 caractères.");
  }
  if (comic.pages.length > maxComicPages) throw new Error("Un projet peut contenir jusqu’à 100 pages.");
  const assets: Blob[] = [];
  const index = new Map<Blob, number>();
  function encodeLayer(layer: LayerEntry): StoredLayer {
    if (layer.kind === "group") return { ...layer, layers: layer.layers.map(encodeLayer) };
    if (layer.kind !== "image") return layer;
    if (typeof layer.source === "string") return { ...layer, source: layer.source };
    let position = index.get(layer.source);
    if (position === undefined) {
      position = assets.length;
      assets.push(layer.source);
      index.set(layer.source, position);
    }
    return { ...layer, source: position };
  }

  const manifest = new Blob([JSON.stringify({
    version: 1,
    comic: {
      ...comic,
      pages: comic.pages.map((page) => ({ ...page, layers: page.layers.map(encodeLayer) })),
    },
    assets: assets.map(({ size, type }) => ({ size, type })),
  })]);
  if (manifest.size > maxManifestSize) throw new Error("Ce projet contient trop de données de mise en page.");
  const header = new ArrayBuffer(4);
  new DataView(header).setUint32(0, manifest.size);
  const file = new Blob([header, manifest, ...assets], { type: comicFileType });
  if (file.size > maxComicFileSize) throw new Error("Le projet dépasse 80 Mio.");
  return { file, manifestSize: manifest.size };
}

export async function decodeComicFile(file: Blob): Promise<Comic> {
  const { manifest, offset } = await inspectComicFile(file);
  const project = manifest.comic as Comic;
  if ((project.plot && !plotSchema.safeParse({ ...project.plot, summary: "" }).success) ||
      (project.seriesPlot && !plotSchema.safeParse(project.seriesPlot).success)) {
    throw new Error("Trame du projet illisible.");
  }
  let start = offset;
  const assets = manifest.assets.map(({ size, type }) => {
    const blob = file.slice(start, start + size, type);
    start += size;
    return blob;
  });
  function decodeLayer(layer: StoredLayer): LayerEntry {
    if (layer.kind === "group") return { ...layer, layers: layer.layers.map(decodeLayer) };
    if (layer.kind !== "image") return layer;
    const source = layer.source;
    if (typeof source === "number" && Number.isInteger(source) && assets[source]) {
      return { ...layer, source: assets[source] };
    }
    if (typeof source === "string" && /^\/comic\/[a-z\d-]+\.webp$/.test(source)) {
      return { ...layer, source };
    }
    throw new Error("Une image du projet est illisible.");
  }
  return {
    ...manifest.comic,
    pages: (manifest.comic.pages as StoredPage[]).map((page) => ({
      ...page, layers: page.layers.map(decodeLayer),
    })),
  };
}
