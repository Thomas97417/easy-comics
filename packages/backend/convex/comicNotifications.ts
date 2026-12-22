import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalMutation, mutation, query, type MutationCtx } from "./_generated/server";
import { authComponent } from "./auth";
import { requireComicUser } from "./comics/shared";

export const deliver = internalMutation({
  args: {
    publicationId: v.id("publications"),
    updatedAt: v.optional(v.number()),
    source: v.union(v.literal("creator"), v.literal("series")),
    cursor: v.union(v.string(), v.null()),
  },
  handler: async (ctx, { publicationId, source, cursor, updatedAt }): Promise<void> => {
    const publication = await ctx.db.get(publicationId);
    if (!publication || publication.isPrivate) return;
    const creator = await ctx.db.get(publication.creatorId);
    if (!creator) return;
    const publishedAt = updatedAt ?? publication._creationTime;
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

    const alerts: Id<"comicNotifications">[] = [];
    await Promise.all(batch.page.map(async (follow) => {
      const { userId } = follow;
      if (userId === creator.userId) return;
      const existing = await ctx.db.query("comicNotifications")
        .withIndex("by_recipient_and_publication", (q) => q.eq("recipientId", userId).eq("publicationId", publicationId))
        .unique();
      const id = existing?._id ?? await ctx.db.insert("comicNotifications", {
        recipientId: userId, publicationId, publishedAt, read: false, ...(updatedAt && { updated: true as const }),
      });
      if (existing && updatedAt && existing.publishedAt < updatedAt) {
        await ctx.db.patch(existing._id, { publishedAt, read: false, updated: true });
      }
      // La passe « créateur » a pu créer la notification avant la passe « série ».
      if (updatedAt === undefined && "chapterEmail" in follow && follow.chapterEmail && follow.chapterEmail.since <= publishedAt) {
        alerts.push(id);
      }
    }));
    if (alerts.length) {
      await ctx.scheduler.runAfter(0, internal.sendEmails.sendChapterBatch, { publicationId, alerts });
    }
    if (!batch.isDone) {
      await ctx.scheduler.runAfter(0, internal.comicNotifications.deliver, {
        publicationId, source, updatedAt, cursor: batch.continueCursor,
      });
    }
  },
});

export const hasUnread = query({
  args: {},
  handler: async (ctx) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) return false;
    const unread = ctx.db.query("comicNotifications")
      .withIndex("by_recipient_and_read", (q) => q.eq("recipientId", user._id).eq("read", false));
    for await (const notification of unread) {
      if ("agent" in notification) return true;
      const publication = await ctx.db.get(notification.publicationId);
      if (publication && !publication.isPrivate) return true;
    }
    return false;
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
      const { _id, publishedAt, read } = notification;
      if ("agent" in notification) {
        return { kind: "agent" as const, _id, publishedAt, read, ...notification.agent };
      }
      const publication = await ctx.db.get(notification.publicationId);
      if (!publication || publication.isPrivate) return null;
      const [creator, series] = await Promise.all([
        ctx.db.get(publication.creatorId),
        publication.seriesId ? ctx.db.get(publication.seriesId) : null,
      ]);
      return {
        kind: "publication" as const,
        _id,
        publicationId: publication._id,
        title: publication.title,
        updated: notification.updated,
        creatorName: creator?.name ?? "Membre Trame",
        seriesTitle: series?.title,
        chapter: publication.chapter,
        webtoon: publication.webtoon,
        publishedAt,
        read,
      };
    }));
    return { ...result, page: page.filter((entry) => entry !== null) };
  },
});

export async function markNotificationRead(ctx: MutationCtx, ownerId: string, id?: Id<"comicNotifications">) {
  if (!id) return;
  const notification = await ctx.db.get(id);
  if (notification?.recipientId === ownerId && !notification.read) {
    await ctx.db.patch(id, { read: true });
  }
}

export const markRead = mutation({
  args: { notificationId: v.id("comicNotifications") },
  handler: async (ctx, { notificationId }) => {
    const user = await requireComicUser(ctx);
    await markNotificationRead(ctx, user._id, notificationId);
  },
});
