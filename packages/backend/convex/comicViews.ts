import { paginationOptsValidator } from "convex/server";
import { historyDays } from "../creator-metrics";
import { utcDay } from "../time";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, mutation, query } from "./_generated/server";
import { syncSeriesCatalog, updateCatalogCount } from "./comics/seriesCatalog";
import { expireChapterView, indexPublication, initializeChapterViews, recordChapterView, viewWindowMs } from "./comics/views";
import { dashboard as chapterResults, audience as newFollowers } from "./comics/dashboard";
import { recentVisit, recordTraffic, summarizeStops, validVisitor } from "./comics/traffic";
import { rateLimiter } from "./rateLimits";

const cleanupBatchSize = 256;

const dashboardArgs = { today: v.number(), paginationOpts: paginationOptsValidator };
export const dashboard = query({ args: dashboardArgs, handler: chapterResults });
export const audience = query({ args: dashboardArgs, handler: newFollowers });

const visitor = { publicationId: v.id("publications"), visitorKey: v.string() };
export const record = mutation({
  args: {
    ...visitor, page: v.optional(v.number()), finished: v.optional(v.boolean()),
    previous: v.optional(v.object(visitor)),
  },
  returns: v.null(),
  handler: async (ctx, report) => {
    const { publicationId, visitorKey, page } = report;
    if (!validVisitor(visitorKey)) return null;
    const publication = await ctx.db.get(publicationId);
    if (!publication || publication.isPrivate) return null;

    if (page !== undefined && (!Number.isInteger(page) || page < 0 || page >= publication.pages.length)) return null;
    const recent = await recentVisit(ctx, publicationId, visitorKey);
    if (recent) {
      await recordTraffic(ctx, publication, recent, report);
      return null;
    }

    // La clé visiteur vient du navigateur. Le plafond porte sur le chapitre, après déduplication.
    const { ok } = await rateLimiter.limit(ctx, "chapterView", { key: publicationId });
    if (!ok) return null;
    const indexed = await indexPublication(ctx, publication);
    const series = await recordChapterView(ctx, publication);
    if (series && indexed) await syncSeriesCatalog(ctx, series.seriesId);
    else if (series) await updateCatalogCount(ctx, series.seriesId, { viewCount: series.count });
    await recordTraffic(ctx, publication, null, report);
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
    const batch = expired.slice(0, cleanupBatchSize);
    await summarizeStops(ctx, batch);
    await Promise.all(batch.map(view => ctx.db.delete(view._id)));
    const oldest = utcDay(Date.now()) - historyDays;
    const outdated = await ctx.db.query("chapterDays").withIndex("by_day", q => q.lte("day", oldest)).take(cleanupBatchSize);
    await Promise.all(outdated.map(row => ctx.db.delete(row._id)));
    if (expired.length > cleanupBatchSize || outdated.length === cleanupBatchSize) {
      await ctx.scheduler.runAfter(0, internal.comicViews.clearExpired, {});
    }
    return null;
  },
});
