import { v } from "convex/values";
import { maxComicTitleLength } from "../../comic-file";
import { invalidSeriesTags, validSeriesTags } from "../../series-tags";
import { internal } from "../_generated/api";
import { internalMutation } from "../_generated/server";
import { recordCreations } from "../comicCreations";
import { syncSeriesCatalog } from "./seriesCatalog";
import { chapterSeries, createSeriesForFirstChapter, ensureCreator, normalizeSearchText } from "./shared";
import { scheduleThumbnail } from "./thumbnails";
import { syncCreatorSearch } from "./visibility";

export const publish = internalMutation({
  args: {
    ownerId: v.string(),
    name: v.string(),
    projectId: v.id("comicProjects"),
    revision: v.number(),
    description: v.string(),
    seriesId: v.optional(v.string()),
    seriesTitle: v.optional(v.string()),
    tags: v.optional(v.array(v.string())),
    pages: v.array(v.id("_storage")),
  },
  handler: async (ctx, args) => {
    const project = await ctx.db.get(args.projectId);
    if (!project || project.ownerId !== args.ownerId) return { error: "Projet introuvable.", status: 404 };
    if (project.publicationIsPrivate) return { error: "Remettez ce chapitre en ligne depuis Mes créations.", status: 409 };
    if (project.publicationId) return { publicationId: project.publicationId, usedUpload: false };
    if (project.revision !== args.revision) {
      return { error: "Le projet a été modifié. Rouvrez la fenêtre de publication.", status: 409 };
    }
    if (project.pageCount !== args.pages.length) return { error: "Des pages sont manquantes.", status: 400 };
    const series = args.seriesId ? await chapterSeries(ctx, args.seriesId, args.ownerId) : null;
    if (args.seriesId && !series) return { error: "Choisissez une de vos séries.", status: 404 };
    const tags = args.tags ?? [];
    if (!validSeriesTags(tags)) return { error: invalidSeriesTags, status: 400 };
    const seriesTitle = (args.seriesTitle ?? project.title).trim();
    if (!series && (!seriesTitle || seriesTitle.length > maxComicTitleLength)) {
      return { error: `Le titre de la série doit contenir de 1 à ${maxComicTitleLength} caractères.`, status: 400 };
    }

    const creatorId = await ensureCreator(ctx, args.ownerId, args.name);
    const lastPublishedAt = Date.now();
    const seriesId = series?._id ?? await createSeriesForFirstChapter(ctx, {
      ownerId: args.ownerId, creatorId, title: seriesTitle, description: args.description,
      tags, cover: args.pages[0], lastPublishedAt,
    });
    const chapter = (series?.chapterCount ?? 0) + 1;
    const publicationId = await ctx.db.insert("publications", {
      creatorId, title: project.title, description: args.description,
      searchText: normalizeSearchText(project.title),
      seriesId, chapter, pages: args.pages, likeCount: 0, commentCount: 0,
    });
    await syncCreatorSearch(ctx, creatorId);
    await ctx.db.patch(project._id, { publicationId });
    await recordCreations(ctx, args.ownerId, project.counted ? 1 : 0);
    await scheduleThumbnail(ctx, publicationId, args.pages[0]);
    if (series) {
      await ctx.db.patch(series._id, {
        chapterCount: chapter,
        creatorId,
        isSearchable: true,
        cover: series.cover ?? args.pages[0],
        lastPublishedAt,
      });
      await ctx.scheduler.runAfter(0, internal.comicNotifications.deliver, { publicationId, source: "series", cursor: null });
    }
    await syncSeriesCatalog(ctx, seriesId);
    await ctx.scheduler.runAfter(0, internal.comicNotifications.deliver, { publicationId, source: "creator", cursor: null });
    return { publicationId, usedUpload: true };
  },
});
