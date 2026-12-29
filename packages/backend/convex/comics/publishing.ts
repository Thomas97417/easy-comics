import { deleteFile } from "../files/storage";
import { fileId, type FileId } from "../files/model";
import { ConvexError, v } from "convex/values";
import { maxComicTitleLength } from "../../comic-file";
import { invalidSeriesTags, validSeriesTags, type SeriesTag } from "../../series-tags";
import { internal } from "../_generated/api";
import { authComponent } from "../auth";
import type { Doc } from "../_generated/dataModel";
import { internalMutation, mutation, type MutationCtx } from "../_generated/server";
import { recordCreations } from "../comicCreations";
import { syncSeriesCatalog } from "./seriesCatalog";
import { requireComicUser, chapterSeries, createSeriesForFirstChapter, ensureCreator } from "./shared";
import { chapterContent, recordVersion, updateChapter, type ChapterRender } from "./chapterUpdates";
import { releaseOriginal } from "./versions";
import { scheduleThumbnail } from "./thumbnails";
import { syncCreatorSearch } from "./visibility";
import { shareDraftCards } from "../agent/cardSeries";

export const publish = internalMutation({
  args: {
    ownerId: v.string(),
    name: v.string(),
    projectId: v.id("comicProjects"),
    revision: v.number(),
    baseVersion: v.optional(v.number()),
    notify: v.optional(v.boolean()),
    republish: v.optional(v.boolean()),
    publishAt: v.optional(v.number()),
    season: v.optional(v.number()),
    chapterTitle: v.optional(v.string()),
    readingDirection: v.optional(v.union(v.literal("ltr"), v.literal("rtl"))),
    firstPageAlone: v.optional(v.boolean()),
    description: v.string(),
    seriesId: v.optional(v.string()),
    seriesTitle: v.optional(v.string()),
    tags: v.optional(v.array(v.string())),
    cover: v.optional(fileId),
    pages: v.array(fileId),
  },
  handler: async (ctx, args) => {
    const project = await ctx.db.get(args.projectId);
    if (!project || project.folder || project.ownerId !== args.ownerId) return { error: "Projet introuvable.", status: 404 };
    if (project.revision !== args.revision) {
      return { error: "Le projet a été modifié. Rouvrez la fenêtre de publication.", status: 409 };
    }
    if (project.publicationId && args.baseVersion === undefined) {
      if (project.publicationIsPrivate) return { error: "Ce chapitre est hors ligne.", status: 409 };
      if (project.publishedRevision === args.revision) return { publicationId: project.publicationId, usedUpload: false };
      return { error: "Confirmez la mise à jour du chapitre.", status: 409 };
    }
    const expected = project.slices?.length ?? project.pageCount;
    if (expected !== args.pages.length || !!project.webtoon !== !!args.cover) {
      return { error: "Des images de la publication sont manquantes.", status: 400 };
    }
    const title = (args.chapterTitle ?? project.title).trim();
    if (!title || title.length > maxComicTitleLength) {
      return { error: `Le titre du chapitre doit contenir de 1 à ${maxComicTitleLength} caractères.`, status: 400 };
    }
    const render = { ...args, title, draftTitle: title === project.title ? undefined : project.title };
    if (args.baseVersion !== undefined) {
      if (!project.publicationId || args.baseVersion !== (project.publicationVersion ?? 1)
        || !!project.publicationIsPrivate !== !!args.republish || project.publishedRevision === args.revision) {
        return { error: "La publication a changé. Vérifiez la version en ligne.", status: 409 };
      }
      if (args.publishAt !== undefined || args.seriesId || args.seriesTitle || args.season !== undefined) {
        return { error: "Cette mise à jour doit conserver le chapitre d’origine.", status: 400 };
      }
      return updateChapter(ctx, project, project.publicationId, render, args.notify);
    }
    const series = args.seriesId ? await chapterSeries(ctx, args.seriesId, args.ownerId) : null;
    if (args.seriesId && !series) return { error: "Choisissez une de vos séries.", status: 404 };
    if (series && series.webtoon !== project.webtoon) {
      return { error: "Le format du projet doit correspondre à celui de la série.", status: 400 };
    }
    const cover = args.cover ?? args.pages[0];
    const tags = args.tags ?? [];
    if (!validSeriesTags(tags)) return { error: invalidSeriesTags, status: 400 };
    const seriesTitle = (args.seriesTitle ?? project.title).trim();
    if (!series && (!seriesTitle || seriesTitle.length > maxComicTitleLength)) {
      return { error: `Le titre de la série doit contenir de 1 à ${maxComicTitleLength} caractères.`, status: 400 };
    }

    if (args.season !== undefined && (!project.webtoon || !Number.isSafeInteger(args.season) || args.season < 1 || args.season > 999)) {
      return { error: "Numéro de saison invalide.", status: 400 };
    }
    if (project.scheduled) return { error: "Ce chapitre est déjà programmé.", status: 409 };
    if (args.publishAt !== undefined) {
      if (!series || !project.slices || !args.cover || !Number.isSafeInteger(args.publishAt) || args.publishAt <= Date.now()) {
        return { error: "Choisissez une série Webtoon et une date future.", status: 400 };
      }
      const job = await ctx.scheduler.runAt(args.publishAt, internal.comics.publishing.release, { projectId: project._id });
      await ctx.db.patch(project._id, { scheduled: {
        original: project.original, pageCount: project.pageCount,
        job, at: args.publishAt, title, draftTitle: render.draftTitle, revision: project.revision, seriesId: series._id,
        pages: args.pages, cover: args.cover, slices: project.slices, description: args.description, season: args.season,
      } });
      await shareDraftCards(ctx, project, series._id);
      return { scheduledAt: args.publishAt, usedUpload: true };
    }
    const publicationId = await publishNow(ctx, project, series, args.name, render, cover, seriesTitle, tags);
    return { publicationId, usedUpload: true };
  },
});

async function publishNow(
  ctx: MutationCtx, project: Doc<"comicProjects">, series: Doc<"series"> | null, name: string,
  args: ChapterRender & { season?: number },
  cover: FileId, seriesTitle: string, tags: SeriesTag[],
) {
  const creatorId = await ensureCreator(ctx, project.ownerId, name);
  const lastPublishedAt = Date.now();
  const seriesId = series?._id ?? await createSeriesForFirstChapter(ctx, {
    ownerId: project.ownerId, creatorId, title: seriesTitle, description: args.description,
    tags, cover, lastPublishedAt, webtoon: project.webtoon,
  });
  const chapter = (series?.chapterCount ?? 0) + 1;
  await shareDraftCards(ctx, project, seriesId);
  const publicationId = await ctx.db.insert("publications", {
    ...chapterContent(project, args), catalogIndexed: true, creatorId, webtoon: project.webtoon,
    seriesId, chapter, season: args.season, likeCount: 0, commentCount: 0,
  });
  await syncCreatorSearch(ctx, creatorId);
  await recordVersion(ctx, project, publicationId, args);
  await recordCreations(ctx, project.ownerId, project.counted ? 1 : 0);
  await scheduleThumbnail(ctx, publicationId, cover);
  if (series) {
    await ctx.db.patch(series._id, {
      chapterCount: chapter,
      publicPageCount: project.webtoon ? undefined : (series.publicPageCount ?? 0) + args.pages.length,
      creatorId,
      isSearchable: true,
      cover: series.cover ?? cover,
      lastPublishedAt,
    });
    await ctx.scheduler.runAfter(0, internal.comicNotifications.deliver, { publicationId, source: "series", cursor: null });
  }
  if (!series && !project.webtoon) await ctx.db.patch(seriesId, { publicPageCount: args.pages.length });
  await syncSeriesCatalog(ctx, seriesId);
  await ctx.scheduler.runAfter(0, internal.comicNotifications.deliver, { publicationId, source: "creator", cursor: null });
  return publicationId;
}

export async function clearRelease(ctx: MutationCtx, project: Doc<"comicProjects">) {
  const snapshot = project.scheduled;
  if (!snapshot) return;
  await ctx.db.patch(project._id, { scheduled: undefined });
  if (snapshot.original && snapshot.original !== project.original) await releaseOriginal(ctx, snapshot.original);
  await Promise.all([...snapshot.pages, snapshot.cover].map((id) => deleteFile(ctx, id)));
}

export const cancelRelease = mutation({
  args: { projectId: v.id("comicProjects"), at: v.number() },
  handler: async (ctx, { projectId, at }) => {
    const user = await requireComicUser(ctx);
    const project = await ctx.db.get(projectId);
    if (!project || project.ownerId !== user._id || project.scheduled?.at !== at) {
      throw new ConvexError("Cette programmation n’est plus disponible.");
    }
    await ctx.scheduler.cancel(project.scheduled.job);
    await clearRelease(ctx, project);
  },
});

// Publier le rendu validé, même si le brouillon a été modifié entre-temps.
export const release = internalMutation({
  args: { projectId: v.id("comicProjects") },
  handler: async (ctx, { projectId }) => {
    const project = await ctx.db.get(projectId);
    const snapshot = project?.scheduled;
    if (!project || !snapshot || snapshot.at > Date.now()) return;
    const series = await chapterSeries(ctx, snapshot.seriesId, project.ownerId);
    const owner = await authComponent.getAnyUserById(ctx, project.ownerId);
    if (!owner || !series?.webtoon || project.publicationId) return clearRelease(ctx, project);
    const frozen = { ...project, slices: snapshot.slices };
    await publishNow(ctx, frozen, series, owner.name, snapshot, snapshot.cover, series.title, []);
  },
});

// La suppression d'un compte annule aussi les sorties qui n’ont pas encore eu lieu.
export const removeUser = internalMutation({
  args: { ownerId: v.string(), keepSeries: v.optional(v.boolean()) },
  handler: async (ctx, { ownerId, keepSeries }) => {
    const notes = keepSeries ? [] : await ctx.db.query("seriesNotes").withIndex("by_owner", (q) => q.eq("ownerId", ownerId)).take(128);
    await Promise.all(notes.map((note) => ctx.db.delete(note._id)));
    const plots = keepSeries ? [] : await ctx.db.query("seriesPlots").withIndex("by_owner", q => q.eq("ownerId", ownerId)).take(8);
    await Promise.all(plots.map(plot => ctx.db.delete(plot._id)));
    const numbers = keepSeries ? [] : await ctx.db.query("seriesDraftNumbers")
      .withIndex("by_draft", q => q.eq("ownerId", ownerId)).take(128);
    await Promise.all(numbers.map(item => ctx.db.delete(item._id)));
    const projects = await ctx.db.query("comicProjects").withIndex("by_owner_and_schedule", (q) =>
      q.eq("ownerId", ownerId).gt("scheduled.at", undefined)).take(2);
    for (const project of projects) {
      if (!project.scheduled) continue;
      await ctx.scheduler.cancel(project.scheduled.job);
      await clearRelease(ctx, project);
    }
    if (notes.length === 128 || plots.length === 8 || numbers.length === 128 || projects.length === 2) {
      await ctx.scheduler.runAfter(0, internal.comics.publishing.removeUser, { ownerId, keepSeries });
    }
  },
});
