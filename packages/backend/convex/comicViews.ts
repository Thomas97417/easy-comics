import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, mutation } from "./_generated/server";
import { syncSeriesCatalog, updateCatalogCount } from "./comics/seriesCatalog";
import { expireChapterView, indexPublication, initializeChapterViews, recordChapterView, viewWindowMs } from "./comics/views";
import { rateLimiter } from "./rateLimits";

const cleanupBatchSize = 256;

export const record = mutation({
  args: { publicationId: v.id("publications"), visitorKey: v.string() },
  returns: v.null(),
  handler: async (ctx, { publicationId, visitorKey }) => {
    if (visitorKey.length !== 64 || /[^0-9a-f]/.test(visitorKey)) return null;
    const publication = await ctx.db.get(publicationId);
    if (!publication || publication.isPrivate) return null;

    const cutoff = Date.now() - viewWindowMs;
    const recentView = await ctx.db.query("recentChapterViews")
      .withIndex("by_publication_and_visitor", (q) => q
        .eq("publicationId", publicationId).eq("visitorKey", visitorKey).gt("_creationTime", cutoff))
      .first();
    if (recentView) return null;

    // La clé visiteur vient du navigateur. Le plafond porte sur le chapitre, après déduplication.
    const { ok } = await rateLimiter.limit(ctx, "chapterView", { key: publicationId });
    if (!ok) return null;
    const indexed = await indexPublication(ctx, publication);
    const series = await recordChapterView(ctx, publication);
    if (series && indexed) await syncSeriesCatalog(ctx, series.seriesId);
    else if (series) await updateCatalogCount(ctx, series.seriesId, { viewCount: series.count });
    await ctx.db.insert("recentChapterViews", { publicationId, visitorKey });
    return null;
  },
});

export const expireWeeklyView = internalMutation({
  args: { publicationId: v.id("publications") },
  handler: (ctx, { publicationId }) => expireChapterView(ctx, publicationId),
});

export const backfillCreatorViews = internalMutation({
  args: { cursor: v.optional(v.string()) },
  handler: async (ctx, { cursor }) => {
    const result = await ctx.db.query("comicViewCounts").paginate({ cursor: cursor ?? null, numItems: 32 });
    for (const counter of result.page) {
      if (counter.weeklyCount !== undefined) continue;
      const id = ctx.db.normalizeId("publications", counter.targetId);
      const chapter = id && await ctx.db.get(id);
      if (chapter) await initializeChapterViews(ctx, chapter, counter);
    }
    if (!result.isDone) {
      await ctx.scheduler.runAfter(0, internal.comicViews.backfillCreatorViews, { cursor: result.continueCursor });
    }
  },
});

export const clearExpired = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const cutoff = Date.now() - viewWindowMs;
    const expired = await ctx.db.query("recentChapterViews")
      .withIndex("by_creation_time", (q) => q.lte("_creationTime", cutoff))
      .take(cleanupBatchSize + 1);
    await Promise.all(expired.slice(0, cleanupBatchSize).map((view) => ctx.db.delete(view._id)));
    if (expired.length > cleanupBatchSize) {
      await ctx.scheduler.runAfter(0, internal.comicViews.clearExpired, {});
    }
    return null;
  },
});
