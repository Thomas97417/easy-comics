import { maxComicTitleLength } from "@my-better-t-app/backend/comic-file";
import { maxMangaPoints } from "@my-better-t-app/backend/bubble-style";
import { z } from "zod";
import { decodeComicFile } from "./project-file";
import { draftStorageKey, writeDraft } from "./storage";
import type { Comic, LayerEntry } from "./model";

const dimension = z.number().int().positive().max(16384);
const id = z.string().min(1).max(256);
const page = z.object({
  id, name: z.string(), width: dimension, height: dimension, background: z.string(),
  margin: z.number().optional(), gapAfter: z.number().optional(), coverOffset: z.number().optional(),
  layers: z.array(z.unknown()), scene: z.string().optional(),
});
const project = z.object({
  title: z.string().trim().min(1).max(maxComicTitleLength),
  scenario: z.string().optional(), readingDirection: z.enum(["ltr", "rtl"]).optional(),
  firstPageAlone: z.boolean().optional(), pages: z.array(page),
});
const point = z.object({ x: z.number(), y: z.number() });
const bounds = point.extend({ width: z.number().positive(), height: z.number().positive() });
const effect = z.object({
  pattern: z.enum(["speed", "focus", "burst", "rain", "dots", "fade", "lines", "cross"]),
  color: z.string(), density: z.number(), weight: z.number(), angle: z.number(), centerX: z.number(), centerY: z.number(),
});
const bubble = z.object({
  shape: z.enum(["rounded", "oval", "rectangle", "cloud", "burst", "manga", "double"]),
  outline: z.string(), tailSide: z.string(), tailShape: z.string(), relief: z.number(), cornerRadius: z.number(),
  tailPosition: z.number(), tailTip: z.number(), tailWidth: z.number(), tailLength: z.number().optional(),
  lobes: z.tuple([bounds, bounds]).optional(), mangaPoints: z.array(point).max(maxMangaPoints).optional(),
});
const layer = bounds.extend({
  id, name: z.string(), kind: z.enum(["text", "image", "panel", "bubble", "effect"]),
  rotation: z.number(), opacity: z.number(), fill: z.string(), border: z.number(), borderColor: z.string(),
  hidden: z.boolean().optional(), locked: z.boolean().optional(), radius: z.number().optional(),
  polygon: z.array(point).optional(), imagePlacement: bounds.optional(), bubbleStyle: bubble.optional(),
});
const text = z.object({
  text: z.string(), font: z.string(), fontSize: z.number().positive(), color: z.string(),
  sound: z.object({ bend: z.number(), taper: z.number(), slant: z.number(), depth: z.number(), shadow: z.string() }).optional(),
  textStroke: z.object({ enabled: z.boolean(), color: z.string(), width: z.number() }).optional(),
});

function validLayers(entries: LayerEntry[], seen = new Set<string>(), depth = 0): boolean {
  if (depth > 32 || !Array.isArray(entries)) return false;
  for (const entry of entries) {
    if (!entry || seen.has(entry.id)) return false;
    seen.add(entry.id);
    if (entry.kind === "group") {
      if (!id.safeParse(entry.id).success || typeof entry.name !== "string" || !validLayers(entry.layers, seen, depth + 1)) return false;
    } else {
      if (!layer.safeParse(entry).success) return false;
      if ((entry.kind === "text" || entry.kind === "bubble") && !text.safeParse(entry).success) return false;
      if (entry.kind === "effect" && !effect.safeParse(entry.effect).success) return false;
      if (entry.kind === "image" && typeof entry.source !== "string" && !entry.source.type.startsWith("image/")) return false;
    }
  }
  return true;
}

// Une archive transportable ne doit jamais se rattacher à la série du compte d’origine.
export async function importProject(file: Blob) {
  const comic = await decodeComicFile(file);
  if (!project.safeParse(comic).success || new Set(comic.pages.map(p => p.id)).size !== comic.pages.length ||
      comic.pages.some(p => !validLayers(p.layers))) throw new Error("Projet incomplet.");
  return storeIndependentDraft({ ...comic, targetSeries: undefined });
}

export function copyTitle(title: string) {
  const suffix = " · Copie";
  return title.slice(0, maxComicTitleLength - suffix.length) + suffix;
}

export async function storeIndependentDraft(comic: Comic) {
  const draftKey = crypto.randomUUID();
  await writeDraft(draftStorageKey(draftKey), { draftKey, comic });
  return { brouillon: draftKey, webtoon: comic.webtoon };
}
