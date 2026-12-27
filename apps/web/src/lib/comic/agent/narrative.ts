import {
  matchingSummaries, maxNarrativeExcerpt, maxNarrativePreviews, maxNarrativeText, mentionedPages, pageMemory,
} from "@my-better-t-app/backend/agent/narrative";
import type { Doc } from "@my-better-t-app/backend/convex/_generated/dataModel";
import { sha256 } from "../../sha256";
import { rotatedBounds } from "../geometry";
import { layerLocations } from "../layer-stack";
import type { Comic, ComicPage, Layer } from "../model";
import { readingOrder } from "../order";
import type { FileId } from "./files";

export type Memory = Doc<"agentMemories">["pages"];
const imageHashes = new WeakMap<Blob, Promise<string>>();

function imageHash(source: string | Blob) {
  if (typeof source === "string") return source;
  const cached = imageHashes.get(source);
  if (cached) return cached;
  const hash = sha256(source).catch((error) => {
    imageHashes.delete(source);
    throw error;
  });
  imageHashes.set(source, hash);
  return hash;
}

// Blob identity changes after a reload and JSON serializes every Blob as {}.
async function fingerprint(page: ComicPage, layers: Layer[]) {
  const { width, height, background } = page;
  const content = await Promise.all(layers.map(async (layer) => layer.kind === "image"
    ? { ...layer, source: await imageHash(layer.source) }
    : layer));
  return sha256(JSON.stringify({ width, height, background, content }));
}

function excerpt(page: ComicPage, layers: Layer[], limit: number) {
  const lines = readingOrder(page.layers, new Set(layers)).filter((layer) => layer.kind !== "panel")
    .map((layer) => "text" in layer ? layer.text.trim() : `[${layer.name.slice(0, 80)}]`);
  const text = lines.join("\n");
  if (text.length <= limit) return text;
  const start = Math.floor((limit - 3) / 2);
  return text.slice(0, start) + "\n…\n" + text.slice(start + 3 - limit);
}

export function storyPages(comic: Comic, active: string, wholeChapter = false) {
  const pages = wholeChapter ? comic.pages : comic.pages.slice(0, comic.pages.findIndex(p => p.id === active) + 1);
  return pages.flatMap((page, index) => {
    const layers = layerLocations(page.layers).flatMap(({ entry: layer }) => {
      if (layer.kind === "group" || layer.hidden || !layer.opacity) return [];
      const { x, y, width, height } = rotatedBounds(layer);
      return x < page.width && y < page.height && x + width > 0 && y + height > 0 ? [layer] : [];
    });
    const illustrated = layers.some(layer => layer.kind === "image");
    return illustrated || layers.some(layer => "text" in layer && layer.text.trim())
      ? [{ page, layers, illustrated, number: index + 1, active: page.id === active }] : [];
  });
}

export type Story = ReturnType<typeof storyPages>;

export async function readStory(story: Story) {
  const older = Math.max(0, story.length - maxNarrativePreviews);
  const remaining = maxNarrativeText - maxNarrativePreviews * maxNarrativeExcerpt;
  const olderLimit = Math.min(maxNarrativeExcerpt, Math.floor(remaining / Math.max(1, older)));
  // Read one page at a time to avoid buffering the entire comic in memory.
  const entries = [];
  for (const { page, layers, number, illustrated, active } of story) {
    const hash = await fingerprint(page, layers);
    entries.push({
      page, number, fingerprint: hash, illustrated, active,
      excerpt: excerpt(page, layers, entries.length < older ? olderLimit : maxNarrativeExcerpt),
    });
  }
  return entries;
}

// Keep the stored version for conflict detection, even if the canvas has moved on.
export function matchMemory(entries: Awaited<ReturnType<typeof readStory>>, memory: Memory) {
  const saved = new Map(memory.map((entry) => [entry.pageId, entry]));
  return entries.map((entry) => {
    const prior = saved.get(entry.page.id);
    return { ...entry, prior, cached: pageMemory(prior, entry.fingerprint) };
  });
}

export type NarrativeEntry = ReturnType<typeof matchMemory>[number];

export async function readNarrative(story: Story, memory: Memory) {
  return matchMemory(await readStory(story), memory);
}

export function narrativePreviews(entries: NarrativeEntry[], request: string) {
  const mentioned = mentionedPages(request);
  // Only rank summaries that still match the page (or were corrected by its author).
  const newestFirst = entries.filter((entry) => entry.illustrated).reverse();
  const previews = new Set(newestFirst.slice(0, 1));
  for (const entry of newestFirst) {
    if (previews.size < maxNarrativePreviews && mentioned.has(entry.number)) previews.add(entry);
  }
  // Local edits still need the working page when the story continues beyond it.
  const active = newestFirst.find(entry => entry.active);
  if (active && previews.size < maxNarrativePreviews) previews.add(active);
  // Recurring names can otherwise occupy every slot on every request.
  const unseen = newestFirst.filter(entry => !entry.cached?.summary);
  if (previews.size < maxNarrativePreviews && unseen.length && !unseen.some(entry => previews.has(entry))) {
    previews.add(unseen[0]);
  }
  for (const entry of matchingSummaries(newestFirst, request)) {
    if (previews.size < maxNarrativePreviews) previews.add(entry);
  }
  for (const entry of unseen) {
    if (previews.size < maxNarrativePreviews) previews.add(entry);
  }
  return previews;
}

export async function prepareNarrative(
  story: Story, memory: Memory, attached: ReadonlyMap<ComicPage, FileId>,
  upload: (page: ComicPage) => Promise<FileId>, request = "",
) {
  const entries = await readNarrative(story, memory);
  const previews = narrativePreviews(entries, request);
  return Promise.all(entries.map(async (entry) => {
    const { page, fingerprint, excerpt, illustrated, cached } = entry;
    const preview = previews.has(entry)
      ? attached.get(page) ?? cached?.preview ?? await upload(page)
      : undefined;
    return { pageId: page.id, fingerprint, excerpt, illustrated, preview };
  }));
}
