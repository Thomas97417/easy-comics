import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import { maxCommentLength } from "../comic-file";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, mutation, query, type MutationCtx } from "./_generated/server";
import { authComponent } from "./auth";
import { blockFor, clearReports as cleanReports, commentAccess, eraseComment, isModerator } from "./comics/moderation";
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
    const viewer = await authComponent.safeGetAuthUser(ctx);
    const owner = viewer && await ctx.db.get(publication.creatorId);
    const moderate = !!viewer && (isModerator(viewer._id) || owner?.userId === viewer._id);
    const page = await Promise.all(result.page.map(async ({ _id, _creationTime, authorId, authorName, body, editedAt }) => {
      if (viewer && authorId && await blockFor(ctx, viewer._id, authorId)) return null;
      const own = !!viewer && authorId === viewer._id;
      return { _id, _creationTime, authorName, body, editedAt, own, canRemove: own || moderate,
        canBlock: !!viewer && !own && !!authorId };
    }));
    return { ...result, page: page.filter(comment => comment !== null) };
  },
});

export const comment = mutation({
  args: { publicationId: v.id("publications"), body: v.string() },
  handler: async (ctx, { publicationId, body }) => {
    const user = await requireComicUser(ctx);
    const publication = await ctx.db.get(publicationId);
    if (!publication || publication.isPrivate) throw new ConvexError("Cette publication est introuvable.");
    const creator = await ctx.db.get(publication.creatorId);
    if (creator && await blockFor(ctx, creator.userId, user._id)) throw new ConvexError("Vous ne pouvez pas commenter ce chapitre.");
    await rateLimiter.limit(ctx, "comment", { key: user._id, throws: true });
    await ctx.db.insert("comments", {
      publicationId, authorId: user._id,
      body: comicText(body, maxCommentLength, "Le commentaire", true),
      authorName: authorName(user.name),
    });
    await ctx.db.patch(publicationId, { commentCount: publication.commentCount + 1 });
  },
});

const target = { commentId: v.id("comments") };

export const editComment = mutation({
  args: { ...target, body: v.string(), previous: v.string() },
  handler: async (ctx, { commentId, body, previous }) => {
    const { user, own, comment, creator, chapter } = await commentAccess(ctx, commentId);
    if (!own || chapter.isPrivate || await blockFor(ctx, creator.userId, user._id)) throw new ConvexError("Modification impossible.");
    if (previous !== comment.body) throw new ConvexError("Le commentaire a changé. Rouvrez-le avant de le modifier.");
    await rateLimiter.limit(ctx, "comment", { key: user._id, throws: true });
    await ctx.db.patch(commentId, { body: comicText(body, maxCommentLength, "Le commentaire", true), editedAt: Date.now() });
  },
});

export const removeComment = mutation({
  args: target,
  handler: async (ctx, { commentId }) => {
    const { own, moderate, comment } = await commentAccess(ctx, commentId);
    if (!own && !moderate) throw new ConvexError("Suppression impossible.");
    await eraseComment(ctx, comment);
  },
});

export const clearReports = internalMutation({
  args: target,
  handler: (ctx, { commentId }) => cleanReports(ctx, commentId),
});

export const report = mutation({
  args: { ...target, reason: v.string() },
  handler: async (ctx, { commentId, reason }) => {
    const { user, own, comment, creator, chapter } = await commentAccess(ctx, commentId);
    if (own || chapter.isPrivate) throw new ConvexError("Signalement impossible.");
    const existing = await ctx.db.query("commentReports").withIndex("by_comment", q =>
      q.eq("commentId", commentId).eq("reporterId", user._id)).unique();
    if (existing) return;
    await rateLimiter.limit(ctx, "comment", { key: user._id, throws: true });
    await ctx.db.insert("commentReports", {
      commentId, publicationId: chapter._id, ownerId: creator.userId, reporterId: user._id,
      reason: comicText(reason, 500, "Le motif", true), body: comment.body,
    });
  },
});

export const reports = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    const user = await requireComicUser(ctx);
    const all = ctx.db.query("commentReports");
    const reports = isModerator(user._id) ? all : all.withIndex("by_owner", q => q.eq("ownerId", user._id));
    const result = await reports.order("desc").paginate(paginationOpts);
    const page = await Promise.all(result.page.map(async report => {
      const chapter = await ctx.db.get(report.publicationId);
      const comment = await ctx.db.get(report.commentId);
      if (!chapter || !comment) return null;
      return { _id: report._id, _creationTime: report._creationTime, commentId: comment._id,
        reason: report.reason, original: report.body, title: chapter.title, author: comment.authorName,
        body: comment.body, publicationId: chapter.isPrivate ? null : chapter._id };
    }));
    return { ...result, page: page.filter(item => item !== null) };
  },
});

export const dismissReport = mutation({
  args: { id: v.id("commentReports") },
  handler: async (ctx, { id }) => {
    const user = await requireComicUser(ctx);
    const report = await ctx.db.get(id);
    if (!report || (!isModerator(user._id) && report.ownerId !== user._id)) throw new ConvexError("Signalement introuvable.");
    await ctx.db.delete(id);
  },
});

export const block = mutation({
  args: target,
  handler: async (ctx, { commentId }) => {
    const { user, comment, own } = await commentAccess(ctx, commentId);
    if (!comment.authorId || own) throw new ConvexError("Blocage impossible.");
    if (await blockFor(ctx, user._id, comment.authorId)) return;
    await rateLimiter.limit(ctx, "reaction", { key: user._id, throws: true });
    await ctx.db.insert("blockedAuthors", { userId: user._id, authorId: comment.authorId, name: comment.authorName });
  },
});

export const blocked = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    const user = await requireComicUser(ctx);
    const result = await ctx.db.query("blockedAuthors").withIndex("by_user", q => q.eq("userId", user._id)).paginate(paginationOpts);
    return { ...result, page: result.page.map(({ _id, name }) => ({ _id, name })) };
  },
});

export const unblock = mutation({
  args: { id: v.id("blockedAuthors") },
  handler: async (ctx, { id }) => {
    const user = await requireComicUser(ctx);
    if ((await ctx.db.get(id))?.userId !== user._id) throw new ConvexError("Blocage introuvable.");
    await ctx.db.delete(id);
  },
});
