import { isR2File } from "../files/storage";
import { fileId, type FileId } from "../files/model";
import { v, type Infer } from "convex/values";
import { internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { internalMutation, internalQuery, type MutationCtx } from "../_generated/server";
import { coverSource } from "./shared";

type CoverId = Id<"series"> | Id<"publications">;
const thumbnailSize = v.union(v.literal("card"), v.literal("search"));
export type ThumbnailSize = Infer<typeof thumbnailSize>;
export type ThumbnailTarget = { id: CoverId; source: FileId };

export async function scheduleThumbnail(ctx: MutationCtx, id: CoverId, source: FileId) {
  if (!isR2File(ctx, source)) return;
  await ctx.scheduler.runAfter(0, internal.comics.thumbnailWorker.generate, { id, source });
}

async function saveThumbnail(ctx: MutationCtx, { id, source, file, size }: ThumbnailTarget & { file: FileId; size: ThumbnailSize }) {
  const entry = await ctx.db.get(id);
  const field = size === "card" ? "cardThumbnail" : "searchThumbnail";
  if (!entry || entry[field] || coverSource(entry) !== source) return false;

  // Rattacher la miniature au chapitre et à la série dans la même transaction.
  const patch = { [field]: file };
  await ctx.db.patch(id, patch);
  if ("pages" in entry && entry.seriesId) {
    const series = await ctx.db.get(entry.seriesId);
    if (series?.cover === source && !series[field]) {
      await ctx.db.patch(series._id, patch);
    }
  }
  return true;
}

export const save = internalMutation({
  args: {
    id: v.union(v.id("series"), v.id("publications")),
    source: fileId,
    file: fileId,
    size: thumbnailSize,
  },
  handler: saveThumbnail,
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
      if (!source || !isR2File(ctx, source)) return [];
      const sizes: ThumbnailSize[] = [];
      if (!entry.cardThumbnail) sizes.push("card");
      if (!entry.searchThumbnail) sizes.push("search");
      return sizes.length ? [{ id: entry._id, source, sizes }] : [];
    });
    return { targets, cursor: isDone ? null : continueCursor };
  },
});
