import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, mutation, query } from "./_generated/server";
import { authComponent } from "./auth";
import { requireComicUser } from "./comics/shared";

export const deliver = internalMutation({
  args: {
    publicationId: v.id("publications"),
    source: v.union(v.literal("creator"), v.literal("series")),
    cursor: v.union(v.string(), v.null()),
  },
  handler: async (ctx, { publicationId, source, cursor }): Promise<void> => {
    const publication = await ctx.db.get(publicationId);
    if (!publication) return;
    const creator = await ctx.db.get(publication.creatorId);
    if (!creator) return;
    const publishedAt = publication._creationTime;
    const options = { cursor, numItems: 64 };
    const seriesId = publication.seriesId;
    const batch = source === "creator"
      ? await ctx.db.query("creatorFollows")
        .withIndex("by_creator", (q) => q.eq("creatorId", creator._id).lt("_creationTime", publishedAt))
        .paginate(options)
      : seriesId
        ? await ctx.db.query("seriesLikes")
          .withIndex("by_series", (q) => q.eq("seriesId", seriesId).lt("_creationTime", publishedAt))
          .paginate(options)
        : null;
    if (!batch) return;

    await Promise.all(batch.page.map(async ({ userId }) => {
      if (userId === creator.userId) return;
      const existing = await ctx.db.query("comicNotifications")
        .withIndex("by_recipient_and_publication", (q) => q.eq("recipientId", userId).eq("publicationId", publicationId))
        .unique();
      if (!existing) {
        await ctx.db.insert("comicNotifications", { recipientId: userId, publicationId, publishedAt, read: false });
      }
    }));
    if (!batch.isDone) {
      await ctx.scheduler.runAfter(0, internal.comicNotifications.deliver, {
        publicationId, source, cursor: batch.continueCursor,
      });
    }
  },
});

export const hasUnread = query({
  args: {},
  handler: async (ctx) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) return false;
    return !!(await ctx.db.query("comicNotifications")
      .withIndex("by_recipient_and_read", (q) => q.eq("recipientId", user._id).eq("read", false))
      .first());
  },
});

export const listMine = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) return { page: [], isDone: true, continueCursor: "" };
    const result = await ctx.db.query("comicNotifications")
      .withIndex("by_recipient_and_date", (q) => q.eq("recipientId", user._id))
      .order("desc")
      .paginate(paginationOpts);
    const page = await Promise.all(result.page.map(async (notification) => {
      const publication = await ctx.db.get(notification.publicationId);
      if (!publication) return null;
      const [creator, series] = await Promise.all([
        ctx.db.get(publication.creatorId),
        publication.seriesId ? ctx.db.get(publication.seriesId) : null,
      ]);
      return {
        _id: notification._id,
        publicationId: publication._id,
        title: publication.title,
        creatorName: creator?.name ?? "Membre Easy Comics",
        seriesTitle: series?.title,
        chapter: publication.chapter,
        publishedAt: notification.publishedAt,
        read: notification.read,
      };
    }));
    return { ...result, page: page.filter((entry) => entry !== null) };
  },
});

export const markRead = mutation({
  args: { notificationId: v.id("comicNotifications") },
  handler: async (ctx, { notificationId }) => {
    const user = await requireComicUser(ctx);
    const notification = await ctx.db.get(notificationId);
    if (notification?.recipientId === user._id && !notification.read) {
      await ctx.db.patch(notificationId, { read: true });
    }
  },
});
