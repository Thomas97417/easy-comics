import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import { maxCommentLength } from "../comic-file";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, mutation, query, type MutationCtx } from "./_generated/server";
import { updateCatalogCount } from "./comics/seriesCatalog";
import { authorName, comicText, creatorRelationship, publicationLike, requireComicUser, seriesRelationship } from "./comics/shared";
import { publicChapterCount } from "./comics/visibility";
import { rateLimiter } from "./rateLimits";

export const likePublication = mutation({
  args: { publicationId: v.id("publications"), liked: v.boolean() },
  handler: async (ctx, { publicationId, liked }) => {
    const user = await requireComicUser(ctx);
    const publication = await ctx.db.get(publicationId);
    if (!publication || publication.isPrivate) throw new ConvexError("Cette publication est introuvable.");
    const existing = await publicationLike(ctx, publicationId, user._id);
    if (Boolean(existing) === liked) return;
    await rateLimiter.limit(ctx, "reaction", { key: user._id, throws: true });
    if (existing) await ctx.db.delete(existing._id);
    else await ctx.db.insert("publicationLikes", { publicationId, userId: user._id });
    await ctx.db.patch(publicationId, { likeCount: publication.likeCount + (liked ? 1 : -1) });
  },
});

async function seriesReaction(ctx: MutationCtx, seriesId: Id<"series">) {
  const { _id: userId } = await requireComicUser(ctx);
  const series = await ctx.db.get(seriesId);
  if (!series || !publicChapterCount(series)) throw new ConvexError("Cette série est introuvable.");
  return { userId, series, ...await seriesRelationship(ctx, seriesId, userId) };
}

async function changeCounts(
  ctx: MutationCtx, series: Doc<"series">, { likes = 0, follows = 0 }: { likes?: number; follows?: number },
) {
  const likeCount = Math.max(0, series.likeCount + likes);
  const followCount = Math.max(0, (series.followCount ?? series.likeCount) + follows);
  await ctx.db.patch(series._id, { likeCount, followCount });
  if (follows) await updateCatalogCount(ctx, series._id, { followCount });
}

export const likeSeries = mutation({
  args: { seriesId: v.id("series"), liked: v.boolean() },
  handler: async (ctx, { seriesId, liked }) => {
    const { userId, series, liked: current, follow, heart } = await seriesReaction(ctx, seriesId);
    if (current === liked) return;
    await rateLimiter.limit(ctx, "reaction", { key: userId, throws: true });
    if (liked) await ctx.db.insert("seriesHearts", { seriesId, userId });
    else if (heart) await ctx.db.delete(heart._id);
    // Détacher l'ancien cœur sans déplacer le suivi ni modifier sa cloche.
    else if (follow) await ctx.db.patch(follow._id, { separateLike: true });
    await changeCounts(ctx, series, { likes: liked ? 1 : -1 });
  },
});

export const followSeries = mutation({
  args: { seriesId: v.id("series"), following: v.boolean() },
  handler: async (ctx, { seriesId, following }) => {
    const { userId, series, follow } = await seriesReaction(ctx, seriesId);
    if (!!follow === following) return;
    await rateLimiter.limit(ctx, "reaction", { key: userId, throws: true });
    if (follow) {
      if (!follow.separateLike) await ctx.db.insert("seriesHearts", { seriesId, userId });
      await ctx.db.delete(follow._id);
    } else {
      await ctx.db.insert("seriesLikes", { seriesId, userId, separateLike: true });
    }
    await changeCounts(ctx, series, { follows: following ? 1 : -1 });
  },
});

export const removeUser = internalMutation({
  args: { userId: v.string() },
  handler: async (ctx, { userId }) => {
    const limit = 16;
    const [follows, hearts] = await Promise.all([
      ctx.db.query("seriesLikes").withIndex("by_user", q => q.eq("userId", userId)).take(limit),
      ctx.db.query("seriesHearts").withIndex("by_user", q => q.eq("userId", userId)).take(limit),
    ]);
    // Les deux lots peuvent viser les mêmes compteurs. Un ancien suivi vaut aussi un cœur.
    for (const follow of follows) {
      await ctx.db.delete(follow._id);
      const series = await ctx.db.get(follow.seriesId);
      if (series) await changeCounts(ctx, series, { follows: -1, likes: follow.separateLike ? 0 : -1 });
    }
    for (const heart of hearts) {
      await ctx.db.delete(heart._id);
      const series = await ctx.db.get(heart.seriesId);
      if (series) await changeCounts(ctx, series, { likes: -1 });
    }
    if (follows.length === limit || hearts.length === limit) {
      await ctx.scheduler.runAfter(0, internal.comicInteractions.removeUser, { userId });
    }
  },
});

export const follow = mutation({
  args: { creatorId: v.id("creators"), following: v.boolean() },
  handler: async (ctx, { creatorId, following }) => {
    const user = await requireComicUser(ctx);
    const creator = await ctx.db.get(creatorId);
    if (!creator) throw new ConvexError("Ce profil est introuvable.");
    if (creator.userId === user._id) throw new ConvexError("Vous ne pouvez pas vous abonner à votre propre profil.");
    const existing = await creatorRelationship(ctx, creatorId, user._id);
    if (Boolean(existing) === following) return;
    await rateLimiter.limit(ctx, "reaction", { key: user._id, throws: true });
    if (existing) await ctx.db.delete(existing._id);
    else await ctx.db.insert("creatorFollows", { creatorId, userId: user._id });
  },
});

export const listComments = query({
  args: { publicationId: v.id("publications"), paginationOpts: paginationOptsValidator },
  handler: async (ctx, { publicationId, paginationOpts }) => {
    const publication = await ctx.db.get(publicationId);
    if (!publication || publication.isPrivate) return { page: [], isDone: true, continueCursor: "" };
    const result = await ctx.db.query("comments").withIndex("by_publication", (q) => q.eq("publicationId", publicationId))
      .order("desc").paginate(paginationOpts);
    return {
      ...result,
      page: result.page.map(({ _id, _creationTime, authorName, body }) => ({ _id, _creationTime, authorName, body })),
    };
  },
});

export const comment = mutation({
  args: { publicationId: v.id("publications"), body: v.string() },
  handler: async (ctx, { publicationId, body }) => {
    const user = await requireComicUser(ctx);
    const publication = await ctx.db.get(publicationId);
    if (!publication || publication.isPrivate) throw new ConvexError("Cette publication est introuvable.");
    await rateLimiter.limit(ctx, "comment", { key: user._id, throws: true });
    await ctx.db.insert("comments", {
      publicationId,
      body: comicText(body, maxCommentLength, "Le commentaire", true),
      authorName: authorName(user.name),
    });
    await ctx.db.patch(publicationId, { commentCount: publication.commentCount + 1 });
  },
});
