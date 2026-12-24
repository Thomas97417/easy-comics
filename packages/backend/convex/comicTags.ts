import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import type { SeriesTag } from "../series-tags";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { action, internalMutation, query } from "./_generated/server";
import { syncSeriesCatalog } from "./comics/seriesCatalog";
import { refresh, snapshot } from "./comics/tagPopularity";
import { migrateTagTotals } from "./comics/tagTotals";
import { indexPublication } from "./comics/views";

// Lecture du dernier classement publié, compatible avec les pages déjà ouvertes.
// Aucun abonnement à cette requête ne déclenche de recalcul à l’expiration.
export const weekly = query({
  args: { paginationOpts: v.optional(paginationOptsValidator) },
  handler: async (ctx, { paginationOpts }) => {
    const result = await snapshot(ctx);
    return { ...result, page: paginationOpts?.cursor ? [] : result.page, isDone: true, continueCursor: "" };
  },
});

export const popular = action({
  args: {},
  handler: async (ctx): Promise<{ tag: SeriesTag; count: number }[]> => {
    const read = () => ctx.runQuery(api.comicTags.weekly, {});
    const current = await read();
    if (current.expiresAt > Date.now()) return current.page;

    const lease = await ctx.runMutation(internal.comics.tagPopularity.claim, {});
    if (lease !== null) {
      const updated = await refresh(ctx, lease, current.page);
      if (updated) return updated;
    }
    // Une visite simultanée attend brièvement la publication du même résultat.
    for (const delay of [0, 50, 100, 200, 400, 800, 1600]) {
      if (delay) await new Promise(resolve => setTimeout(resolve, delay));
      const latest = await read();
      if (latest.expiresAt > Date.now()) return latest.page;
    }
    return current.page;
  },
});

export const backfillTotals = internalMutation({
  args: {},
  handler: async (ctx) => {
    const result = await migrateTagTotals(ctx);
    if (result.hasMore) await ctx.scheduler.runAfter(0, internal.comicTags.backfillTotals, {});
    return result;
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
