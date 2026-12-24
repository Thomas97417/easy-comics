import { ConvexError } from "convex/values";
import { internalMutation } from "../_generated/server";
import { recordCreations } from "../comicCreations";
import { syncSeriesCatalog } from "./seriesCatalog";
import { createSeriesForFirstChapter } from "./shared";
import { scheduleThumbnail } from "./thumbnails";
import { getViewCounter, indexPublication } from "./views";
import { syncCreatorSearch } from "./visibility";

const batchSize = 32;

export const linkStandaloneChapters = internalMutation({
  args: {},
  handler: async (ctx) => {
    const pending = await ctx.db.query("publications")
      .withIndex("by_series_and_visibility_and_chapter", (q) => q.eq("seriesId", undefined))
      .take(batchSize + 1);
    const batch = pending.slice(0, batchSize);
    const owners = new Set<string>();

    for (const publication of batch) {
      const { _id, _creationTime, creatorId, title, description, genre, slug, cover, pages, isPrivate } = publication;
      const creator = await ctx.db.get(creatorId);
      if (!creator) throw new ConvexError(`Auteur introuvable pour la publication ${_id}.`);
      owners.add(creator.userId);
      const conflictingSlug = slug && await ctx.db.query("series").withIndex("by_slug", (q) => q.eq("slug", slug)).first();
      const seriesId = await createSeriesForFirstChapter(ctx, {
        ownerId: creator.userId, creatorId, title, description, genre,
        slug: conflictingSlug ? undefined : slug, cover: cover ?? pages[0],
        cardThumbnail: publication.cardThumbnail, searchThumbnail: publication.searchThumbnail,
        coverIsPrivate: isPrivate, privateChapterCount: isPrivate ? 1 : undefined,
        lastPublishedAt: isPrivate ? undefined : _creationTime,
      });
      const views = await getViewCounter(ctx, _id);
      if (views) await ctx.db.insert("comicViewCounts", { targetId: seriesId, count: views.count });
      await ctx.db.patch(_id, { seriesId, chapter: 1 });
      await indexPublication(ctx, { ...publication, seriesId });
      await syncSeriesCatalog(ctx, seriesId);
      if (!publication.cardThumbnail || !publication.searchThumbnail) await scheduleThumbnail(ctx, _id, cover ?? pages[0]);
    }

    for (const ownerId of owners) await recordCreations(ctx, ownerId);
    for (const creatorId of new Set(batch.map((entry) => entry.creatorId))) {
      await syncCreatorSearch(ctx, creatorId);
    }
    return { linked: batch.length, hasMore: pending.length > batchSize };
  },
});
