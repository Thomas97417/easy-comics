import { ConvexError, v } from "convex/values";
import { filenames, pageSize, publications, series } from "../../collection/manifest";
import { comicFileType } from "../../comic-file";
import type { Id } from "../_generated/dataModel";
import { internalMutation, type QueryCtx } from "../_generated/server";
import { authComponent } from "../auth";
import { recordCreations } from "../comicCreations";
import { creatorByUser } from "./creatorProfile";
import { syncSeriesCatalog } from "./seriesCatalog";
import { createSeriesForFirstChapter, ensureCreator, normalizeSearchText } from "./shared";
import { scheduleThumbnail } from "./thumbnails";
import { syncCreatorSearch } from "./visibility";

const owner = { ownerId: v.string(), expectedName: v.string() };

// Vérifier aussi lors de l’écriture pour éviter une double publication entre deux imports.
async function checkCollection(ctx: QueryCtx, ownerId: string, expectedName: string) {
  const user = await authComponent.getAnyUserById(ctx, ownerId);
  if (!user || user.name !== expectedName) throw new ConvexError("Le compte ne correspond pas à l’auteur attendu.");
  const creator = await creatorByUser(ctx, ownerId);
  const albums = await Promise.all(series.map(({ slug }) =>
    ctx.db.query("series").withIndex("by_slug", (q) => q.eq("slug", slug)).unique(),
  ));
  const stories = await Promise.all(publications.map(({ slug }) =>
    ctx.db.query("publications").withIndex("by_slug", (q) => q.eq("slug", slug)).unique(),
  ));
  if (!albums.some(Boolean) && !stories.some(Boolean)) return false;
  if (creator && albums.every((s) => s?.ownerId === ownerId && s.creatorId === creator._id)
    && stories.every((p) => p?.creatorId === creator._id)) return true;
  throw new ConvexError("Collection incomplète ou déjà attribuée à un autre compte.");
}

export const prepare = internalMutation({
  args: owner,
  handler: async (ctx, { ownerId, expectedName }) => {
    if (await checkCollection(ctx, ownerId, expectedName)) return { imported: true, uploads: [] };
    const uploads = await Promise.all(filenames.map(async (name) => ({
      name, url: await ctx.storage.generateUploadUrl(),
    })));
    return { imported: false, uploads };
  },
});

export const publish = internalMutation({
  args: { ...owner, files: v.record(v.string(), v.id("_storage")) },
  handler: async (ctx, { ownerId, expectedName, files }) => {
    if (await checkCollection(ctx, ownerId, expectedName)) return { imported: false };
    await Promise.all(filenames.map(async (name) => {
      const file = files[name] && await ctx.db.system.get(files[name]);
      const type = name.endsWith(".comic") ? comicFileType : "image/webp";
      if (!file || !file.size || file.contentType !== type) throw new ConvexError(`Fichier invalide : ${name}`);
    }));

    // L’import de l’historique ne doit pas notifier les abonnés pour chaque planche.
    const creatorId = await ensureCreator(ctx, ownerId, expectedName);
    const seriesIds = new Map<string, Id<"series">>();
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
      const { slug, title, genre, transcript, seriesSlug, chapter } = story;
      const cover = files[`${slug}-apercu.webp`];
      const seriesId = seriesSlug !== undefined ? seriesIds.get(seriesSlug) : await createSeriesForFirstChapter(ctx, {
        ownerId, creatorId, slug, title, genre, tags: story.tags, description: "", cover, lastPublishedAt: Date.now(),
      });
      if (!seriesId) throw new ConvexError(`La série du chapitre ${slug} est introuvable.`);
      if (!seriesSlug) await syncSeriesCatalog(ctx, seriesId);
      const publicationId = await ctx.db.insert("publications", {
        creatorId, slug, title, genre, description: "", seriesId, chapter: chapter ?? 1,
        searchText: normalizeSearchText(title),
        pages: [files[`${slug}.webp`]], pageInfo: [{ ...pageSize, alt: transcript }],
        cover, likeCount: 0, commentCount: 0,
      });
      await scheduleThumbnail(ctx, publicationId, cover);
      await ctx.db.insert("comicProjects", {
        ownerId, draftKey: crypto.randomUUID(), title, publicationId,
        pageCount: 1, original: files[`${slug}.comic`], revision: 1, updatedAt: Date.now(),
      });
    }
    await recordCreations(ctx, ownerId);
    await syncCreatorSearch(ctx, creatorId);
    const firstChapterSeries = publications.filter((publication) => !publication.seriesSlug).length;
    return { imported: true, creatorId, series: seriesIds.size + firstChapterSeries, publications: publications.length };
  },
});
