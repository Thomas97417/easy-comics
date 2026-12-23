import { discard } from "../files/storage";
import { fileId, metadata } from "../files/model";
import { reserve, receive } from "../files/uploads";
import { organize, organizePages } from "../files/organize";
import { folders } from "../files/paths";
import type { Id } from "../_generated/dataModel";
import { internal } from "../_generated/api";
import { ConvexError, v } from "convex/values";
import { edition, sequenceMetadata } from "../../collection/editions";
import { comicFileType, maxComicFileSize, maxPublicationPageSize } from "../../comic-file";
import { internalAction, internalMutation } from "../_generated/server";
import { recordCreations } from "../comicCreations";
import { planImport } from "./importPlan";
import { syncSeriesCatalog } from "./seriesCatalog";
import { createSeriesForFirstChapter, ensureCreator, normalizeSearchText } from "./shared";
import { scheduleThumbnail } from "./thumbnails";
import { syncCreatorSearch } from "./visibility";

const selection = { ownerId: v.string(), expectedName: v.string(), sequences: v.optional(sequenceMetadata) };

export const prepare = internalMutation({
  args: { ...selection, info: v.optional(v.record(v.string(), metadata)) },
  handler: async (ctx, { ownerId, expectedName, sequences, info }) => {
    const { filenames } = await planImport(ctx, ownerId, expectedName, edition(sequences));
    if (!filenames.length) return { imported: true, uploads: [] };
    if (!info || filenames.some(name => !info[name])) throw new ConvexError("Métadonnées d’import manquantes.");
    const signed = await reserve(ctx, ownerId, "import", filenames.map(name => info[name]));
    return { imported: false, uploads: signed.map((upload, i) => ({ ...upload, name: filenames[i] })) };
  },
});

export const finish = internalAction({
  args: { ...selection, files: v.record(v.string(), v.string()) },
  handler: async (ctx, { files, ...args }): Promise<{ imported: boolean }> => {
    const checked = await receive(ctx, args.ownerId, "import", Object.values(files));
    let imported = false;
    try {
      const result = await ctx.runMutation(internal.comics.importCollection.publish, {
        ...args, files: Object.fromEntries(Object.keys(files).map((name, i) => [name, checked[i].id])),
      });
      imported = result.imported;
      return result;
    } finally {
      if (!imported) await discard(ctx, ...checked.map(file => file.id));
    }
  },
});

export const publish = internalMutation({
  args: { ...selection, files: v.record(v.string(), fileId) },
  handler: async (ctx, { ownerId, expectedName, sequences, files }) => {
    const { series, publications, filenames, seriesIds } = await planImport(ctx, ownerId, expectedName, edition(sequences));
    if (!publications.length) return { imported: false };
    await Promise.all(filenames.map(async (name) => {
      const file = files[name] && await ctx.db.get(files[name]);
      const type = name.endsWith(".comic") ? comicFileType : name.endsWith(".jpg") ? "image/jpeg" : "image/webp";
      const limit = type === comicFileType ? maxComicFileSize : maxPublicationPageSize;
      if (!file || !file.size || file.size > limit || file.contentType !== type) throw new ConvexError(`Fichier invalide : ${name}`);
    }));

    // L’import de l’historique ne doit pas notifier les abonnés pour chaque planche.
    const creatorId = await ensureCreator(ctx, ownerId, expectedName);
    const pageTotals = new Map<Id<"series">, number>();
    for (const { chapters, ...album } of series) {
      const cover = files[`${album.slug}.webp`];
      const seriesId = await ctx.db.insert("series", {
        ...album, ownerId, creatorId, cover,
        searchText: normalizeSearchText(album.title),
        isSearchable: chapters.length > 0,
        chapterCount: chapters.length, likeCount: 0, lastPublishedAt: Date.now(),
      });
      await organize(ctx, cover, folders.series(seriesId));
      await scheduleThumbnail(ctx, seriesId, cover);
      seriesIds.set(album.slug, seriesId);
    }
    for (const story of publications) {
      const { slug, title, genre, seriesSlug, chapter, webtoon, description, pageInfo, pageCount, slices } = story;
      const cover = files[story.cover];
      const seriesId = seriesSlug !== undefined ? seriesIds.get(seriesSlug) : await createSeriesForFirstChapter(ctx, {
        ownerId, creatorId, slug, title, genre, tags: story.tags, description, webtoon, cover, lastPublishedAt: Date.now(),
      });
      if (!seriesId) throw new ConvexError(`La série du chapitre ${slug} est introuvable.`);
      if (!seriesSlug) seriesIds.set(slug, seriesId);
      if (webtoon && seriesSlug) {
        await ctx.db.patch(seriesId, { chapterCount: chapter, lastPublishedAt: Date.now(), isSearchable: true });
      }
      pageTotals.set(seriesId, (pageTotals.get(seriesId) ?? 0) + story.pages.length);
      const pages = story.pages.map(key => files[key]);
      const original = files[`${slug}.comic`];
      const publicationId = await ctx.db.insert("publications", {
        creatorId, slug, title, genre, description, webtoon, seriesId, chapter: chapter ?? 1,
        searchText: normalizeSearchText(title),
        pages, pageInfo, catalogIndexed: true,
        cover, likeCount: 0, commentCount: 0,
      });
      await scheduleThumbnail(ctx, publicationId, cover);
      await organizePages(ctx, publicationId, { pages, cover });
      const projectId = await ctx.db.insert("comicProjects", {
        ownerId, draftKey: crypto.randomUUID(), title, publicationId,
        pageCount, webtoon, slices, original, revision: 1, updatedAt: Date.now(),
      });
      await organize(ctx, original, folders.project(ownerId, projectId));
    }
    for (const [id, count] of pageTotals) {
      const album = await ctx.db.get(id);
      if (album && !album.webtoon) await ctx.db.patch(id, { publicPageCount: (album.publicPageCount ?? 0) + count });
      await syncSeriesCatalog(ctx, id);
    }
    await recordCreations(ctx, ownerId);
    await syncCreatorSearch(ctx, creatorId);
    const firstChapterSeries = publications.filter((publication) => !publication.seriesSlug).length;
    return { imported: true, creatorId, series: series.length + firstChapterSeries, publications: publications.length };
  },
});
