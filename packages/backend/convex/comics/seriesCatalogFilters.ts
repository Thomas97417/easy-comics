import { paginationOptsValidator } from "convex/server";
import { ConvexError, v, type Infer, type ObjectType } from "convex/values";
import { stream } from "convex-helpers/server/stream";
import {
  hasSeriesCriteria, invalidSeriesTags, matchesSeriesCriteria, tagsForSeries, validChapterRange, validSeriesTags,
  type SeriesTag,
} from "../../series-tags";
import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import schema from "../schema";
import { seriesStatus } from "./seriesInfo";
import { publicationsInRange } from "./seriesPublicationRange";
import { publicChapterCount } from "./visibility";

export const seriesSort = v.union(
  v.literal("recentes"), v.literal("anciennes"), v.literal("vues"),
  v.literal("suivies"), v.literal("chapitres"), v.literal("titre"),
);

type Sort = Infer<typeof seriesSort>;
const sortIndexes = {
  recentes: "publication", anciennes: "publication", vues: "views",
  suivies: "follows", chapitres: "chapters", titre: "title",
} as const;

export const catalogFilters = {
  paginationOpts: paginationOptsValidator, webtoon: v.optional(v.boolean()),
  tags: v.optional(v.array(v.string())), excludedTags: v.optional(v.array(v.string())),
  releaseStatus: v.optional(seriesStatus), minChapters: v.optional(v.number()), maxChapters: v.optional(v.number()),
};
type Filters = ObjectType<typeof catalogFilters>;

export function validateCatalogFilters({ tags = [], excludedTags = [], ...criteria }: Omit<Filters, "paginationOpts">) {
  if (!validSeriesTags(tags) || !validSeriesTags(excludedTags) || tags.some(tag => excludedTags.includes(tag))) {
    throw new ConvexError(invalidSeriesTags);
  }
  if (!validChapterRange(criteria)) throw new ConvexError("Nombre de chapitres invalide.");
  return { tags, excludedTags };
}

export function rankedSeries(ctx: QueryCtx, sort: Sort, tags: SeriesTag[], webtoon?: boolean) {
  const index = sortIndexes[sort];
  const catalog = ctx.db.query("seriesCatalog");
  const items = webtoon === undefined
    ? catalog.withIndex(`by_tags_and_${index}`, q => q.eq("tagKey", tags[0]))
    : catalog.withIndex(`by_format_${index}`, q => q.eq("webtoon", webtoon || undefined).eq("tagKey", tags[0]));
  return items.order(sort === "anciennes" || sort === "titre" ? "asc" : "desc");
}

async function filteredPage(ctx: QueryCtx, filters: Filters, sort: Sort, tags: SeriesTag[], excludedTags: SeriesTag[]) {
  const { paginationOpts, webtoon, releaseStatus, minChapters, maxChapters } = filters;
  const tag = tags[0];
  // Les anciennes lignes sans statut restent utilisables pendant la reprise.
  const legacy = releaseStatus && await ctx.db.query("seriesCatalog")
    .withIndex("by_status_publication", q => q.eq("releaseStatus", undefined).eq("tagKey", tag)).first();
  const status = legacy ? undefined : releaseStatus;
  const index = sortIndexes[sort];
  const min = minChapters ?? 1;
  const max = maxChapters ?? Number.MAX_SAFE_INTEGER;
  const dateRange = index === "publication" && (min > 1 || maxChapters !== undefined) && min !== max;
  const checkSeries = tags.length > 1 || excludedTags.length > 0 || !!legacy || dateRange;
  const catalog = checkSeries ? stream(ctx.db, schema).query("seriesCatalog") : ctx.db.query("seriesCatalog");
  const direction = sort === "anciennes" || sort === "titre" ? "asc" : "desc";
  const chapterIndex = index === "chapters" || (index === "publication" && min === max);
  const statusIndex = status && (chapterIndex || index === "publication");
  function byChapters() {
    if (status) return catalog.withIndex("by_status_chapters", q =>
      q.eq("releaseStatus", status).eq("tagKey", tag).gte("chapterCount", min).lte("chapterCount", max));
    if (webtoon !== undefined) return catalog.withIndex("by_format_chapters", q =>
      q.eq("webtoon", webtoon || undefined).eq("tagKey", tag).gte("chapterCount", min).lte("chapterCount", max));
    return catalog.withIndex("by_tags_and_chapters", q => q.eq("tagKey", tag).gte("chapterCount", min).lte("chapterCount", max));
  }
  function orderedRows() {
    if (chapterIndex) return byChapters();
    if (index === "publication" && status) return catalog.withIndex("by_status_publication", q =>
      q.eq("releaseStatus", status).eq("tagKey", tag));
    return webtoon === undefined
      ? catalog.withIndex(`by_tags_and_${index}`, q => q.eq("tagKey", tag))
      : catalog.withIndex(`by_format_${index}`, q => q.eq("webtoon", webtoon || undefined).eq("tagKey", tag));
  }
  async function match(row: Doc<"seriesCatalog">) {
    // Écarter les candidats sur la ligne de classement avant toute lecture de la série.
    if (webtoon !== undefined && !!row.webtoon !== webtoon) return null;
    const criteria = row.releaseStatus ? filters : { minChapters, maxChapters };
    if (!matchesSeriesCriteria(row.releaseStatus, row.chapterCount, criteria)) return null;
    const series = await ctx.db.get(row.seriesId);
    if (!series || series.lastPublishedAt === undefined || publicChapterCount(series) < 1) return null;
    if (!row.releaseStatus && !matchesSeriesCriteria(series.releaseInfo?.status, publicChapterCount(series), filters)) return null;
    if (tags.length > 1 || excludedTags.length) {
      const assigned = new Set(tagsForSeries(series));
      if (excludedTags.some(tag => assigned.has(tag)) || !tags.every(tag => assigned.has(tag))) return null;
    }
    return { series, viewCount: row.viewCount };
  }

  const opts = { ...paginationOpts, maximumRowsRead: 256 };
  const ordered = orderedRows().order(direction);
  if ("map" in ordered) {
    if (dateRange) {
      const chapters = byChapters().order(direction);
      if ("map" in chapters) return publicationsInRange(ordered, chapters, min, max).map(match).paginate(opts);
    }
    return ordered.map(match).paginate(opts);
  }

  // N'appliquer en complément que les conditions qui ne figurent pas dans l'index
  // de tri. Un filtre simple ne doit pas diviser la page dès la première ligne rejetée.
  let rows = ordered;
  if (!chapterIndex && (min > 1 || maxChapters !== undefined)) {
    rows = rows.filter(q => q.and(q.gte(q.field("chapterCount"), min), q.lte(q.field("chapterCount"), max)));
  }
  if (statusIndex && webtoon !== undefined) rows = rows.filter(q => q.eq(q.field("webtoon"), webtoon || undefined));
  if (status && !statusIndex) rows = rows.filter(q => q.eq(q.field("releaseStatus"), status));
  const result = await rows.paginate(opts);
  const page = await Promise.all(result.page.map(match));
  return { ...result, page: page.filter(entry => entry !== null) };
}

export async function catalogPage(ctx: QueryCtx, filters: Filters, sort: Sort = "recentes") {
  const { tags, excludedTags } = validateCatalogFilters(filters);
  const { paginationOpts, webtoon } = filters;
  if (tags.length > 1 || excludedTags.length || hasSeriesCriteria(filters)) {
    return filteredPage(ctx, filters, sort, tags, excludedTags);
  }
  if (webtoon === undefined && !tags.length && (sort === "recentes" || sort === "anciennes")) {
    const result = await ctx.db.query("series")
      .withIndex("by_last_publication", q => q.gt("lastPublishedAt", undefined))
      .order(sort === "recentes" ? "desc" : "asc")
      .paginate(paginationOpts);
    const page = result.page.filter(series => publicChapterCount(series) > 0)
      .map(series => ({ series, viewCount: undefined }));
    return { ...result, page };
  }
  const result = await rankedSeries(ctx, sort, tags, webtoon).paginate(paginationOpts);
  const entries = await Promise.all(result.page.map(async (row) => {
    const series = await ctx.db.get(row.seriesId);
    if (!series || series.lastPublishedAt === undefined || publicChapterCount(series) < 1) return null;
    return { series, viewCount: row.viewCount };
  }));
  return { ...result, page: entries.filter(entry => entry !== null) };
}
