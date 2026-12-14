import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { internalMutation, internalQuery, type MutationCtx } from "../_generated/server";
import { coverSource } from "./shared";

type CoverId = Id<"series"> | Id<"publications">;
export type ThumbnailTarget = { id: CoverId; source: Id<"_storage"> };

export async function scheduleThumbnail(ctx: MutationCtx, id: CoverId, source: Id<"_storage">) {
  await ctx.scheduler.runAfter(0, internal.comics.thumbnailWorker.generate, { id, source });
}

export async function saveThumbnail(ctx: MutationCtx, { id, source, bytes }: ThumbnailTarget & { bytes: ArrayBuffer }) {
  const entry = await ctx.db.get(id);
  if (!entry || entry.searchThumbnail || coverSource(entry) !== source) return false;

  // L’image et son rattachement sont enregistrés dans la même transaction.
  const searchThumbnail = await ctx.storage.store(new Blob([bytes], { type: "image/webp" }));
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
    source: v.id("_storage"),
    bytes: v.bytes(),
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
      return source && !entry.searchThumbnail ? [{ id: entry._id, source }] : [];
    });
    return { targets, cursor: isDone ? null : continueCursor };
  },
});
