import { fileId, metadata, type FileId } from "../files/model";
import { deleteFile } from "../files/storage";
import { v, type Infer } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { internalMutation, internalQuery, type MutationCtx } from "../_generated/server";
import { coverSource } from "./shared";

type CoverId = Id<"series"> | Id<"publications">;
const thumbnailSize = v.union(v.literal("card"), v.literal("search"));
export type ThumbnailSize = Infer<typeof thumbnailSize>;
export type ThumbnailTarget = { id: CoverId; source: FileId };

export async function scheduleThumbnail(ctx: MutationCtx, id: CoverId, source: FileId) {
  await ctx.scheduler.runAfter(0, internal.comics.thumbnailWorker.generate, { id, source });
}

// Une republication crée un nouvel objet même si la première page est identique.
export async function sameCover(ctx: MutationCtx, previous: FileId | undefined, next: FileId) {
  if (!previous || previous === next) return previous === next;
  const [a, b] = await Promise.all([ctx.db.get(previous), ctx.db.get(next)]);
  return !!a && !!b && a.size === b.size && a.sha256 === b.sha256;
}

async function inUse(ctx: MutationCtx, id: FileId) {
  for (const table of ["publications", "series"] as const) {
    if (await ctx.db.query(table).withIndex("by_card_thumbnail", q => q.eq("cardThumbnail", id)).first() ||
      await ctx.db.query(table).withIndex("by_search_thumbnail", q => q.eq("searchThumbnail", id)).first()) return true;
  }
  return false;
}

// Exécuter après le remplacement du chapitre et de sa série, dans la même mutation.
export async function releaseThumbnails(ctx: MutationCtx, previous: (Doc<"publications"> | Doc<"series">)[]) {
  const candidates = new Set(previous.flatMap(entry => [entry.cardThumbnail, entry.searchThumbnail]));
  for (const id of candidates) {
    if (!id || await inUse(ctx, id)) continue;
    const file = await ctx.db.get(id);
    if (file && !file.pending && !file.destination && file.key.startsWith("thumbnails/catalog/")) {
      await deleteFile(ctx, id);
    }
  }
}

function missingSizes(entry: Doc<"series"> | Doc<"publications">) {
  const sizes: ThumbnailSize[] = [];
  if (!entry.cardThumbnail) sizes.push("card");
  if (!entry.searchThumbnail) sizes.push("search");
  return sizes;
}

const target = { id: v.union(v.id("series"), v.id("publications")), source: fileId };

export const prepare = internalQuery({
  args: target,
  handler: async (ctx, { id, source }) => {
    const entry = await ctx.db.get(id);
    if (!entry || coverSource(entry) !== source) return null;
    const sizes = missingSizes(entry);
    if (!sizes.length) return null;
    const file = await ctx.db.get(source);
    if (!file || file.pending) return null;
    return { sizes, key: file.destination ?? file.key, from: file.destination ? file.key : undefined };
  },
});

// Le chapitre a pu changer de couverture pendant le traitement chez Cloudflare.
export const save = internalMutation({
  args: {
    ...target,
    images: v.array(v.object({ size: thumbnailSize, key: v.string(), info: metadata })),
  },
  handler: async (ctx, { id, source, images }) => {
    const entry = await ctx.db.get(id);
    const series = entry && "pages" in entry && entry.seriesId ? await ctx.db.get(entry.seriesId) : null;
    let created = false;
    for (const { size, key, info } of images) {
      const field = size === "card" ? "cardThumbnail" : "searchThumbnail";
      if (!entry || entry[field] || coverSource(entry) !== source) {
        await ctx.scheduler.runAfter(0, internal.files.storage.erase, { key });
        continue;
      }
      const file = await ctx.db.insert("r2Files", { key, ...info });
      await ctx.db.patch(id, { [field]: file });
      if (series?.cover === source && !series[field]) await ctx.db.patch(series._id, { [field]: file });
      created = true;
    }
    return created;
  },
});

export const missing = internalQuery({
  args: {
    table: v.union(v.literal("series"), v.literal("publications")),
    cursor: v.union(v.string(), v.null()),
  },
  handler: async (ctx, { table, cursor }) => {
    const { page, isDone, continueCursor } = await ctx.db.query(table).paginate({ cursor, numItems: 16 });
    const targets = page.flatMap((entry) => {
      const source = coverSource(entry);
      if (!source) return [];
      const sizes = missingSizes(entry);
      return sizes.length ? [{ id: entry._id, source, sizes }] : [];
    });
    return { targets, cursor: isDone ? null : continueCursor };
  },
});
