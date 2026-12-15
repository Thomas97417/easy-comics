import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import { maxComicTitleLength, maxSynopsisLength } from "../comic-file";
import { invalidSeriesTags, tagsForSeries, validSeriesTags } from "../series-tags";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { internalMutation, mutation, query, type QueryCtx } from "./_generated/server";
import { authComponent } from "./auth";
import { recordCreations } from "./comicCreations";
import { rankedSeries, seriesSort, syncSeriesCatalog } from "./comics/seriesCatalog";
import {
  chapterSeries, comicText, creatorRelationship, normalizeSearchText, publicationCard,
  publicCreatorSeries, requireComicUser, seriesCard, seriesLike,
} from "./comics/shared";
import { getViewCounter } from "./comics/views";
import { latestChapterNumber, publicChapterCount, publicSeriesChapters } from "./comics/visibility";
import { rateLimiter } from "./rateLimits";

export const create = mutation({
  args: { title: v.string(), description: v.string(), tags: v.optional(v.array(v.string())) },
  handler: async (ctx, { title, description, tags = [] }) => {
    const user = await requireComicUser(ctx);
    if (!validSeriesTags(tags)) throw new ConvexError(invalidSeriesTags);
    const entry = {
      tags,
      title: comicText(title, maxComicTitleLength, "Le titre", true),
      description: comicText(description, maxSynopsisLength, "Le résumé"),
    };
    await rateLimiter.limit(ctx, "createSeries", { key: user._id, throws: true });
    const id = await ctx.db.insert("series", {
      ...entry,
      searchText: normalizeSearchText(entry.title),
      isSearchable: false,
      ownerId: user._id,
      chapterCount: 0,
      likeCount: 0,
    });
    await recordCreations(ctx, user._id);
    return { _id: id, ...entry, chapterCount: 0 };
  },
});

export const setTags = mutation({
  args: { seriesId: v.id("series"), tags: v.array(v.string()) },
  handler: async (ctx, { seriesId, tags }) => {
    const user = await requireComicUser(ctx);
    if (!validSeriesTags(tags)) throw new ConvexError(invalidSeriesTags);
    const series = await chapterSeries(ctx, seriesId, user._id);
    if (!series) throw new ConvexError("Série introuvable.");
    await rateLimiter.limit(ctx, "creatorEdit", { key: user._id, throws: true });
    await ctx.db.patch(seriesId, { tags });
    await syncSeriesCatalog(ctx, seriesId);
  },
});

export const listMine = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) return { page: [], isDone: true, continueCursor: "" };
    const result = await ctx.db.query("series")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .order("desc")
      .paginate(paginationOpts);
    return {
      ...result,
      page: await Promise.all(result.page.map(async (entry) => ({
        _id: entry._id, title: entry.title, description: entry.description, chapterCount: entry.chapterCount,
        tags: tagsForSeries(entry),
        publishedChapterCount: publicChapterCount(entry),
        cover: entry.cover ? await ctx.storage.getUrl(entry.cover) : null,
      }))),
    };
  },
});

async function seriesCardWithViews(ctx: QueryCtx, entry: Doc<"series">) {
  const [card, views] = await Promise.all([seriesCard(ctx, entry), getViewCounter(ctx, entry._id)]);
  return { ...card, viewCount: views?.count ?? 0 };
}

export const list = query({
  args: { paginationOpts: paginationOptsValidator, sort: v.optional(seriesSort), tags: v.optional(v.array(v.string())) },
  handler: async (ctx, { paginationOpts, sort = "recentes", tags = [] }) => {
    if (!validSeriesTags(tags)) throw new ConvexError(invalidSeriesTags);
    if (!tags.length && (sort === "recentes" || sort === "anciennes")) {
      const result = await ctx.db.query("series")
        .withIndex("by_last_publication", (q) => q.gt("lastPublishedAt", undefined))
        .order(sort === "recentes" ? "desc" : "asc")
        .paginate(paginationOpts);
      return { ...result, page: await Promise.all(result.page.map((entry) => seriesCardWithViews(ctx, entry))) };
    }
    const result = await rankedSeries(ctx, sort, tags).paginate(paginationOpts);
    const cards = await Promise.all(result.page.map(async ({ seriesId, viewCount }) => {
      const series = await ctx.db.get(seriesId);
      if (!series || series.lastPublishedAt === undefined || !publicChapterCount(series)) return null;
      return { ...await seriesCard(ctx, series), viewCount };
    }));
    return { ...result, page: cards.filter((card) => card !== null) };
  },
});

export const backfillCatalog = internalMutation({
  args: { cursor: v.optional(v.string()) },
  handler: async (ctx, { cursor }) => {
    const result = await ctx.db.query("series").paginate({ cursor: cursor ?? null, numItems: 32 });
    await Promise.all(result.page.map(({ _id }) => syncSeriesCatalog(ctx, _id)));
    if (!result.isDone) {
      await ctx.scheduler.runAfter(0, internal.comicSeries.backfillCatalog, { cursor: result.continueCursor });
    }
  },
});

export const listByCreator = query({
  args: { creatorId: v.id("creators"), paginationOpts: paginationOptsValidator },
  handler: async (ctx, { creatorId, paginationOpts }) => {
    const result = await publicCreatorSeries(ctx, creatorId).paginate(paginationOpts);
    return { ...result, page: await Promise.all(result.page.map((entry) => seriesCardWithViews(ctx, entry))) };
  },
});

export const get = query({
  args: { seriesId: v.string() },
  handler: async (ctx, { seriesId }) => {
    const id = ctx.db.normalizeId("series", seriesId);
    const entry = id
      ? await ctx.db.get(id)
      : await ctx.db.query("series").withIndex("by_slug", (q) => q.eq("slug", seriesId)).unique();
    if (!entry?.creatorId || !publicChapterCount(entry)) return null;
    const viewer = await authComponent.safeGetAuthUser(ctx);
    const [card, like, follow, latestChapter] = await Promise.all([
      seriesCardWithViews(ctx, entry),
      viewer ? seriesLike(ctx, entry._id, viewer._id) : null,
      viewer ? creatorRelationship(ctx, entry.creatorId, viewer._id) : null,
      latestChapterNumber(ctx, entry),
    ]);
    return {
      ...card,
      latestChapter,
      viewer: viewer ? { liked: !!like, following: !!follow, own: viewer._id === entry.ownerId } : null,
    };
  },
});

export const chapters = query({
  args: { seriesId: v.id("series"), paginationOpts: paginationOptsValidator },
  handler: async (ctx, { seriesId, paginationOpts }) => {
    const result = await publicSeriesChapters(ctx, seriesId).paginate(paginationOpts);
    return { ...result, page: await Promise.all(result.page.map((entry) => publicationCard(ctx, entry))) };
  },
});
