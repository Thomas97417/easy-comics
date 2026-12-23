import { paginationOptsValidator } from "convex/server";
import { ConvexError, v, type Infer, type ObjectType } from "convex/values";
import { stream } from "convex-helpers/server/stream";
import { invalidSeriesTags, tagsForSeries, validSeriesTags, type SeriesTag } from "../../series-tags";
import type { Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import schema from "../schema";
import { normalizeSearchText } from "./creatorProfile";
import { getViewCounter } from "./views";
import { publicChapterCount } from "./visibility";

export const seriesSort = v.union(
  v.literal("recentes"), v.literal("anciennes"), v.literal("vues"),
  v.literal("suivies"), v.literal("chapitres"), v.literal("titre"),
);

const sortIndexes = {
  recentes: "publication", anciennes: "publication", vues: "views",
  suivies: "follows", chapitres: "chapters", titre: "title",
} as const;

export const catalogFilters = {
  paginationOpts: paginationOptsValidator, webtoon: v.optional(v.boolean()),
  tags: v.optional(v.array(v.string())), excludedTags: v.optional(v.array(v.string())),
};

// Les cartes et les compteurs doivent appliquer exactement les mêmes règles de visibilité et de filtrage.
export async function catalogPage(ctx: QueryCtx, {
  paginationOpts, webtoon, tags = [], excludedTags = [],
}: ObjectType<typeof catalogFilters>, sort: Infer<typeof seriesSort> = "recentes") {
  if (!validSeriesTags(tags) || !validSeriesTags(excludedTags) || tags.some(tag => excludedTags.includes(tag))) {
    throw new ConvexError(invalidSeriesTags);
  }
  if (webtoon === undefined && !tags.length && !excludedTags.length && (sort === "recentes" || sort === "anciennes")) {
    const result = await ctx.db.query("series")
      .withIndex("by_last_publication", (q) => q.gt("lastPublishedAt", undefined))
      .order(sort === "recentes" ? "desc" : "asc")
      .paginate(paginationOpts);
    const page = result.page.filter(series => publicChapterCount(series) > 0)
      .map(series => ({ series, viewCount: undefined }));
    return { ...result, page };
  }
  const ranked = rankedSeries(ctx, sort, tags, webtoon, excludedTags);
  const result = await ranked.paginate("map" in ranked ? { ...paginationOpts, maximumRowsRead: 256 } : paginationOpts);
  const entries = await Promise.all(result.page.map(async (row) => {
    const series = "series" in row ? row.series : await ctx.db.get(row.seriesId);
    if (!series || series.lastPublishedAt === undefined || publicChapterCount(series) < 1) return null;
    return { series, viewCount: row.viewCount };
  }));
  return { ...result, page: entries.filter(entry => entry !== null) };
}

export function rankedSeries(ctx: QueryCtx, sort: Infer<typeof seriesSort>, tags: SeriesTag[], webtoon?: boolean, excludedTags: SeriesTag[] = []) {
  // Les anciennes entrées par tag restent utilisables avant même la reprise du catalogue.
  const catalog = tags.length > 1 || excludedTags.length ? stream(ctx.db, schema).query("seriesCatalog") : ctx.db.query("seriesCatalog");
  const tagKey = tags[0];
  const index = sortIndexes[sort];
  const items = webtoon === undefined
    ? catalog.withIndex(`by_tags_and_${index}`, (q) => q.eq("tagKey", tagKey))
    : catalog.withIndex(`by_format_${index}`, (q) => q.eq("webtoon", webtoon || undefined).eq("tagKey", tagKey));
  const ordered = items.order(sort === "anciennes" || sort === "titre" ? "asc" : "desc");
  if (!("map" in ordered)) return ordered;
  // Sans tag requis, l’entrée globale du catalogue fournit l’ordre et le curseur.
  // Vérifier les deux listes avant de remplir la page.
  return ordered.map(async ({ seriesId, viewCount }) => {
    const series = await ctx.db.get(seriesId);
    if (!series) return null;
    const assigned = new Set(tagsForSeries(series));
    if (excludedTags.some(tag => assigned.has(tag)) || !tags.every(tag => assigned.has(tag))) return null;
    return { seriesId, viewCount, series };
  });
}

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
  if (!series || series.lastPublishedAt === undefined || publicChapterCount(series) < 1) {
    await Promise.all(entries.map((entry) => ctx.db.delete(entry._id)));
    return;
  }
  const views = await getViewCounter(ctx, seriesId);
  const values = {
    seriesId,
    webtoon: series.webtoon,
    seriesCreatedAt: series._creationTime,
    lastPublishedAt: series.lastPublishedAt,
    viewCount: views?.count ?? 0,
    likeCount: series.likeCount,
    chapterCount: publicChapterCount(series),
    titleKey: titleKey(series.title),
    // Pour les titres équivalents, la dernière publication reste prioritaire.
    titleTieBreak: [-series.lastPublishedAt, -series._creationTime],
  };
  const keys = new Set<string | undefined>([undefined, ...tagsForSeries(series)]);
  await Promise.all(entries.map((entry) => keys.delete(entry.tagKey)
    ? ctx.db.replace(entry._id, { ...values, tagKey: entry.tagKey })
    : ctx.db.delete(entry._id)));
  await Promise.all([...keys].map((tagKey) => ctx.db.insert("seriesCatalog", { ...values, tagKey })));
}

export async function updateCatalogCount(
  ctx: MutationCtx, seriesId: Id<"series">, counter: { viewCount: number } | { likeCount: number },
) {
  const entries = await catalogEntries(ctx, seriesId);
  if (entries.length) await Promise.all(entries.map((entry) => ctx.db.patch(entry._id, counter)));
  else await syncSeriesCatalog(ctx, seriesId);
}
