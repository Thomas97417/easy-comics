import { isR2File } from "../files/storage";
import { fileId, type FileId } from "../files/model";
import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { internalMutation, internalQuery, type MutationCtx } from "../_generated/server";
import { coverSource } from "./shared";

type CoverId = Id<"series"> | Id<"publications">;
export type ThumbnailTarget = { id: CoverId; source: FileId };

export async function scheduleThumbnail(ctx: MutationCtx, id: CoverId, source: FileId) {
  if (!isR2File(ctx, source)) return;
  await ctx.scheduler.runAfter(0, internal.comics.thumbnailWorker.generate, { id, source });
}

export async function saveThumbnail(ctx: MutationCtx, { id, source, file }: ThumbnailTarget & { file: FileId }) {
  const entry = await ctx.db.get(id);
  if (!entry || entry.searchThumbnail || coverSource(entry) !== source) return false;

  // Rattacher la miniature au chapitre et à la série dans la même transaction.
  const searchThumbnail = file;
  await ctx.db.patch(id, { searchThumbnail });
  if ("pages" in entry && entry.seriesId) {
    const series = await ctx.db.get(entry.seriesId);
    if (series?.cover === source && !series.searchThumbnail) {
      await ctx.db.patch(series._id, { searchThumbnail });
    }
  }
  return true;
}

export const save = internalMutation({
  args: {
    id: v.union(v.id("series"), v.id("publications")),
    source: fileId,
    file: fileId,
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
      return source && isR2File(ctx, source) && !entry.searchThumbnail ? [{ id: entry._id, source }] : [];
    });
    return { targets, cursor: isDone ? null : continueCursor };
  },
});
