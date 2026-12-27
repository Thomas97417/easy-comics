import { fileUrl } from "./files/storage";
import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { query, type QueryCtx } from "./_generated/server";
import { authComponent } from "./auth";
import { creatorRelationship, publicationCard, publicationLike, publicCreatorSeries, seriesRelationship } from "./comics/shared";
import { getCreatorViews, getViewCounter } from "./comics/views";
import { nextPublicChapter, publicSeriesChapters } from "./comics/visibility";

function publicPublications(ctx: QueryCtx, webtoon?: boolean) {
  if (webtoon !== undefined) return ctx.db.query("publications")
    .withIndex("by_format", (q) => q.eq("webtoon", webtoon || undefined).eq("isPrivate", undefined)).order("desc");
  return ctx.db.query("publications").withIndex("by_visibility", (q) => q.eq("isPrivate", undefined)).order("desc");
}

async function publicationCardWithViews(ctx: QueryCtx, publication: Doc<"publications">, detail = false) {
  const [card, views] = await Promise.all([publicationCard(ctx, publication, detail), getViewCounter(ctx, publication._id)]);
  return { ...card, viewCount: views?.count ?? 0 };
}

// Une série et un créateur ne sont référencés que via leurs chapitres publics.
export const sitemap = query({
  args: { cursor: v.union(v.string(), v.null()) },
  handler: async (ctx, { cursor }) => {
    const result = await publicPublications(ctx).paginate({
      cursor, numItems: 500, maximumBytesRead: 4 * 1024 * 1024,
    });
    return {
      page: result.page.map(({ _id, seriesId, creatorId }) => ({ _id, seriesId, creatorId })),
      next: result.isDone ? null : result.continueCursor,
    };
  },
});

export const list = query({
  args: { paginationOpts: paginationOptsValidator, webtoon: v.optional(v.boolean()) },
  handler: async (ctx, { paginationOpts, webtoon }) => {
    const result = await publicPublications(ctx, webtoon).paginate(paginationOpts);
    return { ...result, page: await Promise.all(result.page.map((entry) => publicationCard(ctx, entry))) };
  },
});

export const latestBySeries = query({
  args: { paginationOpts: paginationOptsValidator, webtoon: v.optional(v.boolean()) },
  handler: async (ctx, { paginationOpts, webtoon }) => {
    const result = await publicPublications(ctx, webtoon).paginate(paginationOpts);
    const seriesIds = new Set(result.page.flatMap(({ seriesId }) => seriesId ? [seriesId] : []));
    const latestIds = new Set(await Promise.all(Array.from(seriesIds, async (seriesId) => {
      const chapter = await publicSeriesChapters(ctx, seriesId).order("desc").first();
      return chapter?._id;
    })));
    const chapters = result.page.filter(({ _id, seriesId }) => !seriesId || latestIds.has(_id));
    return { ...result, page: await Promise.all(chapters.map((chapter) => publicationCardWithViews(ctx, chapter))) };
  },
});

export const listByCreator = query({
  args: { creatorId: v.id("creators"), paginationOpts: paginationOptsValidator },
  handler: async (ctx, { creatorId, paginationOpts }) => {
    const result = await ctx.db.query("publications")
      .withIndex("by_creator_and_visibility", (q) => q.eq("creatorId", creatorId).eq("isPrivate", undefined))
      .order("desc")
      .paginate(paginationOpts);
    return { ...result, page: await Promise.all(result.page.map((entry) => publicationCard(ctx, entry))) };
  },
});

export const get = query({
  args: { publicationId: v.string() },
  handler: async (ctx, { publicationId }) => {
    const id = ctx.db.normalizeId("publications", publicationId);
    const publication = id
      ? await ctx.db.get(id)
      : await ctx.db.query("publications").withIndex("by_slug", (q) => q.eq("slug", publicationId)).unique();
    if (!publication || publication.isPrivate) return null;
    const [viewer, creator, card, pages] = await Promise.all([
      authComponent.safeGetAuthUser(ctx),
      ctx.db.get(publication.creatorId),
      publicationCardWithViews(ctx, publication, true),
      Promise.all(publication.pages.map(async (page, index) => {
        const src = await fileUrl(ctx, page, true);
        const info = publication.pageInfo?.[index];
        return src && info ? { src, ...info } : src;
      })),
    ]);
    const { seriesId, chapter } = publication;
    const [previous, next, like, follow, relationship] = await Promise.all([
      seriesId && chapter !== undefined
        ? ctx.db.query("publications")
          .withIndex("by_series_and_visibility_and_chapter", (q) => q.eq("seriesId", seriesId).eq("isPrivate", undefined).lt("chapter", chapter))
          .order("desc").first()
        : null,
      seriesId && chapter !== undefined ? nextPublicChapter(ctx, seriesId, chapter) : null,
      viewer ? publicationLike(ctx, publication._id, viewer._id) : null,
      viewer ? creatorRelationship(ctx, publication.creatorId, viewer._id) : null,
      viewer && seriesId ? seriesRelationship(ctx, seriesId, viewer._id) : null,
    ]);
    return {
      ...card,
      readingDirection: publication.readingDirection, firstPageAlone: publication.firstPageAlone,
      pages,
      previousChapter: previous ? { _id: previous._id, title: previous.title } : null,
      nextChapter: next ? { _id: next._id, title: next.title } : null,
      viewer: viewer ? {
        liked: !!like, following: !!follow, own: viewer._id === creator?.userId,
        likedSeries: !!relationship?.liked, followedSeries: !!relationship?.follow,
      } : null,
    };
  },
});

export const creator = query({
  args: { creatorId: v.string() },
  handler: async (ctx, { creatorId }) => {
    const id = ctx.db.normalizeId("creators", creatorId);
    const profile = id && await ctx.db.get(id);
    if (!profile) return null;
    const [viewer, views, followers, series, chapters] = await Promise.all([
      authComponent.safeGetAuthUser(ctx),
      getCreatorViews(ctx, profile._id),
      ctx.db.query("creatorFollows").withIndex("by_creator", (q) => q.eq("creatorId", profile._id)).collect(),
      publicCreatorSeries(ctx, profile._id).collect(),
      ctx.db.query("publications")
        .withIndex("by_creator_and_visibility", (q) => q.eq("creatorId", profile._id).eq("isPrivate", undefined))
        .collect(),
    ]);
    return {
      _id: profile._id,
      name: profile.name,
      bio: profile.bio,
      firstPublishedAt: chapters[0]?._creationTime,
      seriesCount: series.length,
      chapterCount: chapters.length,
      genres: [...new Set(series.flatMap(({ tags, genre }) => tags ?? (genre ? [genre] : [])))],
      followerCount: followers.length,
      viewCount: views?.count ?? 0,
      weeklyViewCount: views?.weeklyCount ?? 0,
      viewer: viewer ? {
        following: followers.some(({ userId }) => userId === viewer._id),
        own: viewer._id === profile.userId,
      } : null,
    };
  },
});
