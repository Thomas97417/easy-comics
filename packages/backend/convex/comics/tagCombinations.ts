import type { PaginationOptions } from "convex/server";
import { tagsForSeries } from "../../series-tags";
import type { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { changeTagUsage } from "./tagTotals";
import { publicChapterCount } from "./visibility";

function publicTags(series: Doc<"series">) {
  if (series.lastPublishedAt === undefined || publicChapterCount(series) < 1) return [];
  // Le tag principal détermine l'affichage mais n'a pas d'effet sur les intersections.
  return [...new Set(tagsForSeries(series))].sort();
}

// Une série contribue à un seul groupe, quel que soit le nombre de ses tags ou chapitres.
export async function syncTagCombination(ctx: MutationCtx, series: Doc<"series">) {
  const { tagCombination, webtoon, publicPageCount } = series;
  const tags = publicTags(series);
  const releaseStatus = series.releaseInfo?.status ?? "En cours";
  const chapterCount = publicChapterCount(series);
  const previous = tagCombination && await ctx.db.get(tagCombination);
  if (previous && previous.webtoon === webtoon && previous.chapterCount === chapterCount &&
    previous.releaseStatus === releaseStatus && previous.publicPageCount === publicPageCount && previous.tags.length === tags.length &&
    tags.every((tag, index) => previous.tags[index] === tag)) return;

  const group = tags.length ? await ctx.db.query("seriesTagCombinations")
    .withIndex("by_details_pages", q => q.eq("chapterCount", chapterCount).eq("releaseStatus", releaseStatus)
      .eq("webtoon", webtoon).eq("tags", tags).eq("publicPageCount", publicPageCount)).unique() : null;
  // Un ancien groupe encore en attente sera ajouté avec son effectif à la reprise.
  await changeTagUsage(ctx, previous?.summed ? previous.tags : [], !group || group.summed ? tags : []);
  const details = { tags, webtoon, releaseStatus, chapterCount, publicPageCount, summed: true as const };
  // Pour une combinaison unique, une publication ne nécessite qu'une mise à jour en place.
  if (previous?.count === 1 && tags.length && !group) {
    await ctx.db.patch(previous._id, details);
    return;
  }
  if (previous) {
    if (previous.count === 1) await ctx.db.delete(previous._id);
    else await ctx.db.patch(previous._id, { count: previous.count - 1 });
  }

  let next = null;
  if (tags.length) {
    if (group) {
      await ctx.db.patch(group._id, { count: group.count + 1 });
      next = group._id;
    } else next = await ctx.db.insert("seriesTagCombinations", { ...details, count: 1 });
  }
  if (tagCombination !== next) await ctx.db.patch(series._id, { tagCombination: next });
}

export function pendingTagCombinations(ctx: QueryCtx) {
  return ctx.db.query("series").withIndex("by_combination_and_publication", q =>
    q.eq("tagCombination", undefined).gt("lastPublishedAt", undefined));
}

export async function tagCombinationPage(ctx: QueryCtx, paginationOpts: PaginationOptions) {
  // Pendant la reprise, utiliser une seule source complète pour ne jamais mélanger les deux décomptes.
  const legacy = await ctx.db.query("seriesTagCombinations")
    .withIndex("by_details_pages", q => q.eq("chapterCount", undefined)).first();
  if (legacy || await pendingTagCombinations(ctx).first()) {
    const result = await ctx.db.query("series")
      .withIndex("by_last_publication", q => q.gt("lastPublishedAt", undefined)).paginate(paginationOpts);
    const page = result.page.flatMap(series => {
      const tags = publicTags(series);
      return tags.length ? [{
        tags, webtoon: series.webtoon, publicPageCount: series.publicPageCount, count: 1, chapterCount: publicChapterCount(series),
        releaseStatus: series.releaseInfo?.status ?? "En cours" as const,
      }] : [];
    });
    return { ...result, page };
  }
  const result = await ctx.db.query("seriesTagCombinations").paginate(paginationOpts);
  return { ...result, page: result.page.map(({ tags, webtoon, count, releaseStatus, chapterCount, publicPageCount }) => ({
    tags, webtoon, count, releaseStatus, publicPageCount, chapterCount: chapterCount!,
  })) };
}
