import { fileUrl } from "./files/storage";
import { paginationOptsValidator } from "convex/server";
import { ConvexError, v, type Infer } from "convex/values";
import { maxComicTitleLength, maxSynopsisLength } from "../comic-file";
import { plotSchema, type StoryPlan } from "../story-plan";
import { countSeriesTags, invalidSeriesTags, tagsForSeries, validSeriesTags } from "../series-tags";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { authComponent } from "./auth";
import { recordCreations } from "./comicCreations";
import { syncSeriesCatalog } from "./comics/seriesCatalog";
import { catalogFilters, catalogPage, rankedSeries, seriesSort, validateCatalogFilters } from "./comics/seriesCatalogFilters";
import { pendingTagCombinations, syncTagCombination, tagCombinationPage } from "./comics/tagCombinations";
import {
  chapterSeries, comicText, creatorRelationship, findProjectByDraft, normalizeSearchText, publicationCard,
  publicCreatorSeries, requireComicUser, seriesCard, seriesRelationship,
} from "./comics/shared";
import { pendingUsage, usageTotals } from "./comics/tagTotals";
import { fileId } from "./files/model";
import { replaceCover } from "./comics/covers";
import { illustratedSeries, releaseInfo } from "./comics/seriesInfo";
import { legacyCards } from "./agent/cardSeries";
import { mergedGuide, saveGuide, seriesGuide } from "./agent/seriesGuide";
import { getViewCounter } from "./comics/views";
import { latestChapterNumber, publicChapterCount, publicSeriesChapters } from "./comics/visibility";
import { rateLimiter } from "./rateLimits";

function normalizedRelease(info: Infer<typeof releaseInfo>) {
  return {
    status: info.status,
    frequency: info.status === "En cours" ? comicText(info.frequency, 60, "Le rythme de parution") : "",
  };
}

const creation = v.object({
  releaseInfo: v.optional(releaseInfo), notes: v.optional(v.string()), webtoon: v.optional(v.literal(true)),
  title: v.string(), description: v.string(), tags: v.optional(v.array(v.string())),
});

export async function createSeries(ctx: MutationCtx, { title, description, tags = [], webtoon, releaseInfo, notes }: Infer<typeof creation>) {
  const user = await requireComicUser(ctx);
  if (!validSeriesTags(tags)) throw new ConvexError(invalidSeriesTags);
  const entry = {
    tags, webtoon, releaseInfo: releaseInfo && normalizedRelease(releaseInfo),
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
  if (notes) {
    const series = { _id: id, title: entry.title, ownerId: user._id };
    await saveGuide(ctx, series, await mergedGuide(ctx, series, []), notes);
  }
  await recordCreations(ctx, user._id);
  return { _id: id, ...entry, chapterCount: 0 };
}

export const create = mutation({ args: creation.fields, handler: createSeries });

type SeriesChanges = {
  seriesId: Id<"series">;
  title?: string;
  description?: string;
  resetCover?: boolean;
  webtoon?: boolean;
  tags?: string[];
  releaseInfo?: Infer<typeof releaseInfo>;
  notes?: string;
  previousNotes?: string;
};

async function updateSeries(ctx: MutationCtx, changes: SeriesChanges) {
  const { seriesId, tags, title, description, resetCover, webtoon, releaseInfo, notes, previousNotes } = changes;
  const user = await requireComicUser(ctx);
  if (tags !== undefined && !validSeriesTags(tags)) throw new ConvexError(invalidSeriesTags);
  const series = await chapterSeries(ctx, seriesId, user._id);
  if (!series) throw new ConvexError("Série introuvable.");
  await rateLimiter.limit(ctx, "creatorEdit", { key: user._id, throws: true });
  if (webtoon !== undefined && webtoon !== !!series.webtoon) {
    const draft = await ctx.db.query("comicProjects").withIndex("by_series_drafts", q =>
      q.eq("ownerId", user._id).eq("targetSeries", seriesId)).first();
    const scheduled = await ctx.db.query("comicProjects").withIndex("by_owner_and_schedule", q =>
      q.eq("ownerId", user._id).gt("scheduled.at", undefined)).filter(q => q.eq(q.field("scheduled.seriesId"), seriesId)).first();
    if (series.chapterCount || draft || scheduled) {
      throw new ConvexError("Le format ne peut changer que pour une série sans chapitre, brouillon ni programmation.");
    }
  }
  if (notes !== undefined) await saveGuide(ctx, series, await seriesGuide(ctx, series), notes, previousNotes);
  const name = title === undefined ? undefined : comicText(title, maxComicTitleLength, "Le titre", true);
  await ctx.db.patch(seriesId, {
    ...(webtoon !== undefined && { webtoon: webtoon || undefined }),
    ...(description !== undefined && { description: comicText(description, maxSynopsisLength, "Le résumé") }),
    ...(tags !== undefined && { tags }),
    ...(releaseInfo && { releaseInfo: normalizedRelease(releaseInfo) }),
    ...(name && { title: name, searchText: normalizeSearchText(name) }),
  });
  if (resetCover) await replaceCover(ctx, series);
  await syncSeriesCatalog(ctx, seriesId);
}

export const setTags = mutation({
  args: {
    description: v.optional(v.string()), resetCover: v.optional(v.boolean()), webtoon: v.optional(v.boolean()),
    seriesId: v.id("series"), tags: v.array(v.string()), title: v.optional(v.string()),
    releaseInfo: v.optional(releaseInfo), notes: v.optional(v.string()), previousNotes: v.optional(v.string()),
  },
  handler: (ctx, args) => updateSeries(ctx, args),
});

export const checkCover = internalMutation({
  args: { seriesId: v.optional(v.id("series")) },
  handler: async (ctx, { seriesId }) => {
    const user = await requireComicUser(ctx);
    if (seriesId && !(await chapterSeries(ctx, seriesId, user._id))) throw new ConvexError("Série introuvable.");
    await rateLimiter.limit(ctx, "r2Upload", { key: user._id, throws: true });
  },
});

export const saveIllustrated = internalMutation({
  args: { ...illustratedSeries, file: fileId },
  handler: async (ctx, { file, seriesId, ...fields }) => {
    if (seriesId) await updateSeries(ctx, { seriesId, ...fields });
    const id = seriesId ?? (await createSeries(ctx, { ...fields, webtoon: fields.webtoon || undefined }))._id;
    await replaceCover(ctx, (await ctx.db.get(id))!, file);
  },
});

export const rename = mutation({
  args: { seriesId: v.id("series"), title: v.string() },
  handler: (ctx, args) => updateSeries(ctx, args),
});

async function ownedSeries(ctx: QueryCtx, entry: Doc<"series">, pending?: Awaited<ReturnType<typeof legacyCards>>) {
  return {
    _id: entry._id, title: entry.title, description: entry.description, chapterCount: entry.chapterCount,
    webtoon: entry.webtoon, releaseInfo: entry.releaseInfo, tags: tagsForSeries(entry),
    notes: (await seriesGuide(ctx, entry, pending)).text || undefined,
    publishedChapterCount: publicChapterCount(entry),
    customCover: entry.customCover,
    cover: entry.cover ? await fileUrl(ctx, entry.searchThumbnail ?? entry.cover) : null,
  };
}

// Un brouillon lié à une série peut reprendre les publications antérieures.
// Ne jamais inclure les chapitres suivants lors de la réouverture d'un ancien projet.
export const previousEpisodes = query({
  args: { seriesId: v.string(), draftKey: v.string() },
  handler: async (ctx, { seriesId, draftKey }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    const series = user && await chapterSeries(ctx, seriesId, user._id);
    if (!series) return null;
    const project = await findProjectByDraft(ctx, series.ownerId, draftKey);
    const current = project?.publicationId && await ctx.db.get(project.publicationId);
    if (current && current.seriesId !== series._id) return null;
    const before = current?.chapter ?? series.chapterCount + 1;
    const recent = await ctx.db.query("publications").withIndex("by_series_and_visibility_and_chapter", (q) =>
      q.eq("seriesId", series._id).eq("isPrivate", undefined).lt("chapter", before)).order("desc").take(5);
    if (!recent.length) return null;
    const lastImage = recent[0]?.pages[recent[0].pages.length - 1];
    return {
      series: series.title, webtoon: series.webtoon,
      episodes: recent.reverse().map(({ title, description, chapter }) => ({ title, description, chapter })),
      image: lastImage ? await fileUrl(ctx, lastImage, true) : null,
    };
  },
});

export const getMine = query({
  args: { seriesId: v.string() },
  handler: async (ctx, { seriesId }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    const series = user && await chapterSeries(ctx, seriesId, user._id);
    if (!series) return null;
    const plot = await seriesPlot(ctx, series._id);
    return {
      ...await ownedSeries(ctx, series), plotRevision: plot?.revision ?? 0,
      draftNumbers: await seriesDraftNumbers(ctx, series._id, plot),
      plot: plot ? JSON.parse(plot.data) as StoryPlan : undefined,
    };
  },
});

// Le plan de travail reste distinct des résumés publics et des fiches de l’agent.
export async function seriesDraftNumbers(ctx: QueryCtx, seriesId: Id<"series">, plot: Doc<"seriesPlots"> | null) {
  const numbers = await ctx.db.query("seriesDraftNumbers").withIndex("by_series", q => q.eq("seriesId", seriesId)).collect();
  // Les premiers regroupements étaient enregistrés avec l’intrigue.
  if (!numbers.length) return plot?.draftNumbers;
  return [...plot?.draftNumbers ?? [], ...numbers.map(({ draftKey, number }) => ({ draftKey, number }))];
}

export function seriesPlot(ctx: QueryCtx, seriesId: Id<"series">) {
  return ctx.db.query("seriesPlots").withIndex("by_series", q => q.eq("seriesId", seriesId)).unique();
}

export const saveStoryPlan = mutation({
  args: { seriesId: v.id("series"), revision: v.number(), data: v.string() },
  handler: async (ctx, { seriesId, revision, data }) => {
    const user = await requireComicUser(ctx);
    const series = await chapterSeries(ctx, seriesId, user._id);
    if (!series) throw new ConvexError("Série introuvable.");
    if (new TextEncoder().encode(data).length > 500_000) throw new ConvexError("La trame de la série est trop volumineuse.");
    let value: unknown;
    try { value = JSON.parse(data); } catch { throw new ConvexError("Trame illisible."); }
    const result = plotSchema.safeParse(value);
    if (!result.success || result.data.beats.some(beat => beat.pageId !== undefined))
      throw new ConvexError("Vérifiez les cartes et les fils de la série.");
    const previous = await seriesPlot(ctx, seriesId);
    if ((previous?.revision ?? 0) !== revision) throw new ConvexError("La trame de la série a changé dans un autre chapitre.");
    await rateLimiter.limit(ctx, "creatorEdit", { key: user._id, throws: true });
    const update = { revision: revision + 1, data: JSON.stringify(result.data) };
    if (previous) await ctx.db.patch(previous._id, update);
    else await ctx.db.insert("seriesPlots", { ...update, seriesId, ownerId: user._id });
    return update.revision;
  },
});

export const listMine = query({
  args: { paginationOpts: paginationOptsValidator, webtoon: v.optional(v.boolean()) },
  handler: async (ctx, { paginationOpts, webtoon }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) return { page: [], isDone: true, continueCursor: "" };
    const series = ctx.db.query("series");
    const mine = webtoon === undefined
      ? series.withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      : series.withIndex("by_owner_and_format", (q) => q.eq("ownerId", user._id).eq("webtoon", webtoon || undefined));
    const result = await mine.order("desc").paginate(paginationOpts);
    const pending = await legacyCards(ctx, user._id, true);
    return {
      ...result,
      page: await Promise.all(result.page.map((entry) => ownedSeries(ctx, entry, pending))),
    };
  },
});

async function seriesCardWithViews(ctx: QueryCtx, entry: Doc<"series">, detail = false) {
  const [card, views] = await Promise.all([seriesCard(ctx, entry, detail ? "original" : "card"), getViewCounter(ctx, entry._id)]);
  return { ...card, viewCount: views?.count ?? 0 };
}

export const list = query({
  args: { ...catalogFilters, sort: v.optional(seriesSort) },
  handler: async (ctx, { sort, ...filters }) => {
    const result = await catalogPage(ctx, filters, sort);
    const page = await Promise.all(result.page.map(async ({ series, viewCount }) => viewCount === undefined
      ? seriesCardWithViews(ctx, series)
      : { ...await seriesCard(ctx, series), viewCount }));
    return { ...result, page };
  },
});

export const tagCombinations = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: (ctx, { paginationOpts }) => tagCombinationPage(ctx, paginationOpts),
});

// La recherche n'a besoin que des totaux. Conserver les filtres pour les clients déjà ouverts.
export const tagCounts = query({
  args: catalogFilters,
  handler: async (ctx, { paginationOpts, ...filters }) => {
    validateCatalogFilters(filters);
    const global = Object.keys(filters).length === 0;
    if (global && !(await pendingUsage(ctx).first()) && !(await pendingTagCombinations(ctx).first())) {
      // Un ancien client peut encore demander la suite après la fin de la reprise.
      const page = paginationOpts.cursor === null ? await usageTotals(ctx) : [];
      return { page, isDone: true, continueCursor: "" };
    }
    const result = await tagCombinationPage(ctx, paginationOpts);
    const counts = countSeriesTags(result.page, filters);
    return { ...result, page: Array.from(counts, ([tag, count]) => ({ tag, count })) };
  },
});

// Le genre du dernier webtoon lu suffit. Aucune copie de l’historique.
export const suggestions = query({
  args: {},
  handler: async (ctx) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) return null;
    const recent = await ctx.db.query("comicReadingProgress")
      .withIndex("by_user_and_update", (q) => q.eq("userId", user._id)).order("desc").take(12);
    const read = new Set(recent.map((row) => row.targetId));
    for (const { targetId, progress } of recent) {
      const id = ctx.db.normalizeId("series", targetId);
      const series = id && await ctx.db.get(id);
      if (!series?.webtoon || !publicChapterCount(series)) continue;
      const tag = tagsForSeries(series)[0];
      if (!tag) continue;
      const episode = await ctx.db.get(progress.publicationId);
      if (!episode || episode.isPrivate || episode.seriesId !== id) continue;
      const matches = await rankedSeries(ctx, "vues", [tag], true).take(17);
      const cards = await Promise.all(matches.filter((row) => !read.has(row.seriesId)).slice(0, 5).map(async (row) => {
        const entry = await ctx.db.get(row.seriesId);
        if (!entry?.webtoon || !publicChapterCount(entry)) return null;
        return { ...await seriesCard(ctx, entry), viewCount: row.viewCount };
      }));
      return { tag, series: cards.filter((card) => card !== null) };
    }
    return null;
  },
});

export const backfillCatalog = internalMutation({
  args: { cursor: v.optional(v.string()) },
  handler: async (ctx, { cursor }) => {
    const result = await ctx.db.query("series").paginate({ cursor: cursor ?? null, numItems: 32 });
    // Deux séries du lot peuvent incrémenter le même compteur.
    for (const { _id } of result.page) await syncSeriesCatalog(ctx, _id);
    if (!result.isDone) {
      await ctx.scheduler.runAfter(0, internal.comicSeries.backfillCatalog, { cursor: result.continueCursor });
    }
  },
});

export const backfillTagCombinations = internalMutation({
  args: {},
  handler: async (ctx) => {
    const pending = await pendingTagCombinations(ctx).take(65);
    for (const series of pending.slice(0, 64)) await syncTagCombination(ctx, series);
    if (pending.length > 64) await ctx.scheduler.runAfter(0, internal.comicSeries.backfillTagCombinations, {});
    return { indexed: Math.min(pending.length, 64), hasMore: pending.length > 64 };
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
    const [card, relationship, follow, latestChapter] = await Promise.all([
      seriesCardWithViews(ctx, entry, true),
      viewer ? seriesRelationship(ctx, entry._id, viewer._id) : null,
      viewer ? creatorRelationship(ctx, entry.creatorId, viewer._id) : null,
      latestChapterNumber(ctx, entry),
    ]);
    return {
      ...card,
      latestChapter,
      followCount: entry.followCount ?? entry.likeCount,
      viewer: viewer ? {
        liked: !!relationship?.liked, followedSeries: !!relationship?.follow,
        following: !!follow, own: viewer._id === entry.ownerId,
      } : null,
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

// Les brouillons locaux peuvent viser une série qui n’a encore aucun projet enregistré sur le compte.
export const studioList = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) return { page: [], isDone: true, continueCursor: "" };
    const result = await ctx.db.query("series")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id)).paginate(paginationOpts);
    return { ...result, page: result.page.map(({ _id, title }) => ({ _id, title })) };
  },
});

export const studioDrafts = query({
  args: { seriesId: v.id("series"), paginationOpts: paginationOptsValidator },
  handler: async (ctx, { seriesId, paginationOpts }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    const series = user && await chapterSeries(ctx, seriesId, user._id);
    if (!series) return { page: [], isDone: true, continueCursor: "" };
    const result = await ctx.db.query("comicProjects")
      .withIndex("by_series_drafts", (q) => q.eq("ownerId", series.ownerId).eq("targetSeries", seriesId)
        .eq("publicationId", undefined).eq("scheduled.at", undefined))
      .order("desc").paginate(paginationOpts);
    return {
      ...result,
      page: result.page.filter(item => !item.folder).map(({ _id, draftKey, title, updatedAt, pageCount }) => ({
        projectId: _id, draftKey, title, updatedAt, pageCount,
      })),
    };
  },
});

// L’auteur peut rouvrir ses chapitres passés en privé. Ne renvoyer que les projets éditables.
export const studioChapters = query({
  args: { seriesId: v.id("series"), paginationOpts: paginationOptsValidator },
  handler: async (ctx, { seriesId, paginationOpts }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    const series = user && await chapterSeries(ctx, seriesId, user._id);
    if (!series) return { page: [], isDone: true, continueCursor: "" };
    const result = await ctx.db.query("publications")
      .withIndex("by_series_and_chapter", (q) => q.eq("seriesId", seriesId).gt("chapter", undefined))
      .paginate(paginationOpts);
    const chapters = await Promise.all(result.page.map(async ({ _id, chapter, isPrivate }) => {
      if (chapter === undefined) return null;
      const project = await ctx.db.query("comicProjects").withIndex("by_owner_and_publication", (q) =>
        q.eq("ownerId", series.ownerId).eq("publicationId", _id)).unique();
      return project && !project.folder ? { projectId: project._id, title: project.title, chapter, isPrivate } : null;
    }));
    return { ...result, page: chapters.filter((entry) => entry !== null) };
  },
});
