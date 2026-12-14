import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, mutation } from "./_generated/server";
import { incrementViewCounter } from "./comics/views";

const viewWindowMs = 24 * 60 * 60 * 1000;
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

    await ctx.db.insert("recentChapterViews", { publicationId, visitorKey });
    await incrementViewCounter(ctx, publicationId);
    if (publication.seriesId) await incrementViewCounter(ctx, publication.seriesId);
    return null;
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
