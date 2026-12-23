import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import type { SeriesTag } from "../series-tags";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalMutation, query } from "./_generated/server";
import { syncSeriesCatalog } from "./comics/seriesCatalog";
import { indexPublication } from "./comics/views";

// Seules les séries lues ces sept derniers jours ont des tags dans cet index.
// Les pages de résultats ne contiennent ni série ni identifiant de visiteur.
export const weekly = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    const result = await ctx.db.query("comicViewCounts")
      .withIndex("by_weekly_tags", q => q.gt("weeklyTags", undefined)).paginate(paginationOpts);
    const totals = new Map<SeriesTag, number>();
    for (const row of result.page) {
      for (const tag of new Set(row.weeklyTags)) totals.set(tag, (totals.get(tag) ?? 0) + (row.weeklyCount ?? 0));
    }
    return { ...result, page: Array.from(totals, ([tag, count]) => ({ tag, count })) };
  },
});

export const backfill = internalMutation({
  args: { cursor: v.optional(v.string()) },
  handler: async (ctx, { cursor }) => {
    const result = await ctx.db.query("publications").paginate({ cursor: cursor ?? null, numItems: 32 });
    const updated = new Set<Id<"series">>();
    for (const chapter of result.page) {
      if (chapter.seriesId && await indexPublication(ctx, chapter)) updated.add(chapter.seriesId);
    }
    for (const id of updated) await syncSeriesCatalog(ctx, id);
    if (!result.isDone) await ctx.scheduler.runAfter(0, internal.comicTags.backfill, { cursor: result.continueCursor });
    return { series: updated.size, hasMore: !result.isDone };
  },
});
