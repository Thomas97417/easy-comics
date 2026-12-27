import { tagsForSeries } from "../../series-tags";
import type { Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { normalizeSearchText } from "./creatorProfile";
import { syncTagCombination } from "./tagCombinations";
import { getViewCounter } from "./views";
import { publicChapterCount } from "./visibility";

function titleKey(title: string) {
  // Préfixer chaque nombre par sa longueur pour placer « Tome 2 » avant « Tome 10 ».
  return normalizeSearchText(title).replace(/\d+/g, (digits) => {
    const number = digits.replace(/^0+(?=\d)/, "");
    return number.length.toString().padStart(3, "0") + number;
  });
}

function catalogEntries(ctx: QueryCtx, seriesId: Id<"series">) {
  return ctx.db.query("seriesCatalog").withIndex("by_series", (q) => q.eq("seriesId", seriesId)).collect();
}

// Seules les séries publiques ont une entrée. Les compteurs et les clés de tri
// sont actualisés dans la transaction qui modifie la série ou son audience.
export async function syncSeriesCatalog(ctx: MutationCtx, seriesId: Id<"series">) {
  const [series, entries] = await Promise.all([ctx.db.get(seriesId), catalogEntries(ctx, seriesId)]);
  if (series) await syncTagCombination(ctx, series);
  if (!series || series.lastPublishedAt === undefined || publicChapterCount(series) < 1) {
    await Promise.all(entries.map((entry) => ctx.db.delete(entry._id)));
    return;
  }
  const views = await getViewCounter(ctx, seriesId);
  const tags = tagsForSeries(series);
  if (views?.weeklyCount && JSON.stringify(views.weeklyTags ?? views.countedTags) !== JSON.stringify(tags)) {
    await ctx.db.patch(views._id, { weeklyTags: tags, countedTags: undefined });
  }
  const values = {
    seriesId,
    webtoon: series.webtoon,
    releaseStatus: series.releaseInfo?.status ?? "En cours",
    seriesCreatedAt: series._creationTime,
    lastPublishedAt: series.lastPublishedAt,
    viewCount: views?.count ?? 0,
    // L’index « Plus suivies » conserve son ancienne clé pour les catalogues existants.
    likeCount: series.followCount ?? series.likeCount,
    chapterCount: publicChapterCount(series),
    publicPageCount: series.publicPageCount,
    titleKey: titleKey(series.title),
    // Pour les titres équivalents, la dernière publication reste prioritaire.
    titleTieBreak: [-series.lastPublishedAt, -series._creationTime],
  };
  const keys = new Set<string | undefined>([undefined, ...tags]);
  await Promise.all(entries.map((entry) => keys.delete(entry.tagKey)
    ? ctx.db.replace(entry._id, { ...values, tagKey: entry.tagKey })
    : ctx.db.delete(entry._id)));
  await Promise.all([...keys].map((tagKey) => ctx.db.insert("seriesCatalog", { ...values, tagKey })));
}

export async function updateCatalogCount(
  ctx: MutationCtx, seriesId: Id<"series">, counter: { viewCount: number } | { followCount: number },
) {
  const entries = await catalogEntries(ctx, seriesId);
  const patch = "followCount" in counter ? { likeCount: counter.followCount } : counter;
  if (entries.length) await Promise.all(entries.map((entry) => ctx.db.patch(entry._id, patch)));
  else await syncSeriesCatalog(ctx, seriesId);
}
