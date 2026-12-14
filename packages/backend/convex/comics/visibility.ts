import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { changeCreatorVisibility } from "./views";

export function publicChapterCount(series: Doc<"series">) {
  return series.chapterCount - (series.privateChapterCount ?? 0);
}

export function publicSeriesChapters(ctx: QueryCtx, seriesId: Id<"series">) {
  return ctx.db.query("publications")
    .withIndex("by_series_and_visibility_and_chapter", (q) => q.eq("seriesId", seriesId).eq("isPrivate", undefined));
}

// Le dernier chapitre est déterminé sur l’ensemble des séries du créateur.
export async function creatorSearchFields(ctx: QueryCtx, creatorId: Id<"creators">) {
  const latest = await ctx.db.query("publications")
    .withIndex("by_creator_and_visibility", (q) => q.eq("creatorId", creatorId).eq("isPrivate", undefined))
    .order("desc").first();
  return { isSearchable: !!latest, latestPublicChapterTitle: latest?.title };
}

export async function syncCreatorSearch(ctx: MutationCtx, creatorId: Id<"creators">) {
  await ctx.db.patch(creatorId, await creatorSearchFields(ctx, creatorId));
}

export async function setChapterPublished(ctx: MutationCtx, chapter: Doc<"publications">, published: boolean) {
  await changeCreatorVisibility(ctx, chapter, published);
  const isPrivate = published ? undefined : true;
  await ctx.db.patch(chapter._id, { isPrivate });
  await syncCreatorSearch(ctx, chapter.creatorId);

  const series = chapter.seriesId && await ctx.db.get(chapter.seriesId);
  if (!series) return;

  const latest = await publicSeriesChapters(ctx, series._id).order("desc").first();
  const privateChapterCount = (series.privateChapterCount ?? 0) + (published ? -1 : 1);
  const chapterSuppliesCover = series.cover !== undefined && (
    chapter.cover === series.cover || chapter.pages.includes(series.cover)
  );
  await ctx.db.patch(series._id, {
    privateChapterCount: privateChapterCount || undefined,
    coverIsPrivate: chapterSuppliesCover ? isPrivate : series.coverIsPrivate,
    lastPublishedAt: latest?._creationTime,
    isSearchable: !!series.creatorId && !!latest,
  });
}
