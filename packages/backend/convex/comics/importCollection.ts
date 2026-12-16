import { ConvexError, v } from "convex/values";
import { edition, sequenceMetadata } from "../../collection/editions";
import { comicFileType, maxComicFileSize, maxPublicationPageSize } from "../../comic-file";
import { internalMutation } from "../_generated/server";
import { recordCreations } from "../comicCreations";
import { planImport } from "./importPlan";
import { syncSeriesCatalog } from "./seriesCatalog";
import { createSeriesForFirstChapter, ensureCreator, normalizeSearchText } from "./shared";
import { scheduleThumbnail } from "./thumbnails";
import { syncCreatorSearch } from "./visibility";

const selection = { ownerId: v.string(), expectedName: v.string(), sequences: v.optional(sequenceMetadata) };

export const prepare = internalMutation({
  args: selection,
  handler: async (ctx, { ownerId, expectedName, sequences }) => {
    const { filenames } = await planImport(ctx, ownerId, expectedName, edition(sequences));
    if (!filenames.length) return { imported: true, uploads: [] };
    const uploads = await Promise.all(filenames.map(async (name) => ({
      name, url: await ctx.storage.generateUploadUrl(),
    })));
    return { imported: false, uploads };
  },
});

export const publish = internalMutation({
  args: { ...selection, files: v.record(v.string(), v.id("_storage")) },
  handler: async (ctx, { ownerId, expectedName, sequences, files }) => {
    const { series, publications, filenames, seriesIds } = await planImport(ctx, ownerId, expectedName, edition(sequences));
    if (!publications.length) return { imported: false };
    await Promise.all(filenames.map(async (name) => {
      const file = files[name] && await ctx.db.system.get(files[name]);
      const type = name.endsWith(".comic") ? comicFileType : name.endsWith(".jpg") ? "image/jpeg" : "image/webp";
      const limit = type === comicFileType ? maxComicFileSize : maxPublicationPageSize;
      if (!file || !file.size || file.size > limit || file.contentType !== type) throw new ConvexError(`Fichier invalide : ${name}`);
    }));

    // L’import de l’historique ne doit pas notifier les abonnés pour chaque planche.
    const creatorId = await ensureCreator(ctx, ownerId, expectedName);
    for (const { chapters, ...album } of series) {
      const cover = files[`${album.slug}.webp`];
      const seriesId = await ctx.db.insert("series", {
        ...album, ownerId, creatorId, cover,
        searchText: normalizeSearchText(album.title),
        isSearchable: chapters.length > 0,
        chapterCount: chapters.length, likeCount: 0, lastPublishedAt: Date.now(),
      });
      await scheduleThumbnail(ctx, seriesId, cover);
      await syncSeriesCatalog(ctx, seriesId);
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
      if (!seriesSlug || webtoon) await syncSeriesCatalog(ctx, seriesId);
      const publicationId = await ctx.db.insert("publications", {
        creatorId, slug, title, genre, description, webtoon, seriesId, chapter: chapter ?? 1,
        searchText: normalizeSearchText(title),
        pages: story.pages.map((key) => files[key]), pageInfo,
        cover, likeCount: 0, commentCount: 0,
      });
      await scheduleThumbnail(ctx, publicationId, cover);
      await ctx.db.insert("comicProjects", {
        ownerId, draftKey: crypto.randomUUID(), title, publicationId,
        pageCount, webtoon, slices, original: files[`${slug}.comic`], revision: 1, updatedAt: Date.now(),
      });
    }
    await recordCreations(ctx, ownerId);
    await syncCreatorSearch(ctx, creatorId);
    const firstChapterSeries = publications.filter((publication) => !publication.seriesSlug).length;
    return { imported: true, creatorId, series: series.length + firstChapterSeries, publications: publications.length };
  },
});
