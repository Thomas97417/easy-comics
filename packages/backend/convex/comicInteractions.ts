import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import { maxCommentLength } from "../comic-file";
import { mutation, query } from "./_generated/server";
import { updateCatalogCount } from "./comics/seriesCatalog";
import { authorName, comicText, creatorRelationship, publicationLike, requireComicUser, seriesLike } from "./comics/shared";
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

export const likeSeries = mutation({
  args: { seriesId: v.id("series"), liked: v.boolean() },
  handler: async (ctx, { seriesId, liked }) => {
    const user = await requireComicUser(ctx);
    const series = await ctx.db.get(seriesId);
    if (!series || !publicChapterCount(series)) throw new ConvexError("Cette série est introuvable.");
    const existing = await seriesLike(ctx, seriesId, user._id);
    if (Boolean(existing) === liked) return;
    await rateLimiter.limit(ctx, "reaction", { key: user._id, throws: true });
    if (existing) await ctx.db.delete(existing._id);
    else await ctx.db.insert("seriesLikes", { seriesId, userId: user._id });
    const likeCount = series.likeCount + (liked ? 1 : -1);
    await ctx.db.patch(seriesId, { likeCount });
    await updateCatalogCount(ctx, seriesId, { likeCount });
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
