import { paginationOptsValidator } from "convex/server";
import { ConvexError, v, type Infer, type ObjectType } from "convex/values";
import { stream } from "convex-helpers/server/stream";
import {
  hasSeriesCriteria, invalidSeriesTags, matchesSeriesCriteria, tagsForSeries, validChapterRange, validRange, validSeriesTags,
  type SeriesTag,
} from "../../series-tags";
import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import schema from "../schema";
import { seriesStatus } from "./seriesInfo";
import { publicationsInRange, type LengthRange, type IndexedRange } from "./seriesPublicationRange";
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
  minPages: v.optional(v.number()), maxPages: v.optional(v.number()),
  releaseStatus: v.optional(seriesStatus), minChapters: v.optional(v.number()), maxChapters: v.optional(v.number()),
};
type Filters = ObjectType<typeof catalogFilters>;

export function validateCatalogFilters({ tags = [], excludedTags = [], ...criteria }: Omit<Filters, "paginationOpts">) {
  if (!validSeriesTags(tags) || !validSeriesTags(excludedTags) || tags.some(tag => excludedTags.includes(tag))) {
    throw new ConvexError(invalidSeriesTags);
  }
  if (!validChapterRange(criteria)) throw new ConvexError("Nombre de chapitres invalide.");
  if (!validRange(criteria.minPages, criteria.maxPages)) throw new ConvexError("Nombre de pages invalide.");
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
  const { paginationOpts, webtoon, releaseStatus, minChapters, maxChapters, minPages, maxPages } = filters;
  const tag = tags[0];
  // Les anciennes lignes sans statut restent utilisables pendant la reprise.
  const legacy = releaseStatus && await ctx.db.query("seriesCatalog")
    .withIndex("by_status_publication", q => q.eq("releaseStatus", undefined).eq("tagKey", tag)).first();
  const status = legacy ? undefined : releaseStatus;
  const index = sortIndexes[sort];
  const pages = minPages !== undefined || maxPages !== undefined;
  const min = minChapters ?? 1;
  const max = maxChapters ?? Number.MAX_SAFE_INTEGER;
  const chapters: LengthRange = { field: "chapterCount", min, max };
  const ranges: LengthRange[] = [];
  if (index === "publication") {
    if (min > 1 || maxChapters !== undefined) ranges.push(chapters);
    if (pages) ranges.push({ field: "publicPageCount", min: minPages ?? 1, max: maxPages ?? Number.MAX_SAFE_INTEGER });
  }
  // Une longueur fixe donne directement l'ordre chronologique. Pour deux
  // critères, laisser les deux index concourir, même si l'un des deux est exact.
  const [first] = ranges;
  const fixed = first && ranges.length === 1 && first.min === first.max ? first : undefined;
  const dateRange = ranges.length > 0 && !fixed;
  const checkSeries = tags.length > 1 || excludedTags.length > 0 || !!legacy || dateRange || pages;
  const catalog = checkSeries ? stream(ctx.db, schema).query("seriesCatalog") : ctx.db.query("seriesCatalog");
  const direction = sort === "anciennes" || sort === "titre" ? "asc" : "desc";
  const lengthIndex = index === "chapters" ? chapters : fixed;
  const statusIndex = status && (!!lengthIndex || index === "publication");
  function byLength({ field, min, max }: LengthRange) {
    if (field === "publicPageCount") return status
      ? catalog.withIndex("by_status_pages", q => q.eq("releaseStatus", status).eq("tagKey", tag)
          .gte("publicPageCount", min).lte("publicPageCount", max))
      : catalog.withIndex("by_tags_and_pages", q => q.eq("tagKey", tag).gte("publicPageCount", min).lte("publicPageCount", max));
    if (status) return catalog.withIndex("by_status_chapters", q =>
      q.eq("releaseStatus", status).eq("tagKey", tag).gte("chapterCount", min).lte("chapterCount", max));
    if (webtoon !== undefined) return catalog.withIndex("by_format_chapters", q =>
      q.eq("webtoon", webtoon || undefined).eq("tagKey", tag).gte("chapterCount", min).lte("chapterCount", max));
    return catalog.withIndex("by_tags_and_chapters", q => q.eq("tagKey", tag).gte("chapterCount", min).lte("chapterCount", max));
  }
  function orderedRows() {
    if (lengthIndex) return byLength(lengthIndex);
    if (index === "publication" && status) return catalog.withIndex("by_status_publication", q =>
      q.eq("releaseStatus", status).eq("tagKey", tag));
    return webtoon === undefined
      ? catalog.withIndex(`by_tags_and_${index}`, q => q.eq("tagKey", tag))
      : catalog.withIndex(`by_format_${index}`, q => q.eq("webtoon", webtoon || undefined).eq("tagKey", tag));
  }
  async function match(row: Doc<"seriesCatalog">) {
    // Écarter les candidats sur la ligne de classement avant toute lecture de la série.
    if (webtoon !== undefined && !!row.webtoon !== webtoon) return null;
    const criteria = row.releaseStatus ? filters : { minChapters, maxChapters, minPages, maxPages };
    if (!matchesSeriesCriteria(row.releaseStatus, row.chapterCount, criteria, row.publicPageCount)) return null;
    const series = await ctx.db.get(row.seriesId);
    if (!series || series.lastPublishedAt === undefined || publicChapterCount(series) < 1) return null;
    if (!row.releaseStatus && !matchesSeriesCriteria(series.releaseInfo?.status, publicChapterCount(series), filters, series.publicPageCount)) return null;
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
      const indexes: IndexedRange[] = [];
      for (const range of ranges) {
        const rows = byLength(range).order(direction);
        if ("map" in rows) indexes.push({ ...range, rows });
      }
      return publicationsInRange(ordered, indexes).map(match).paginate(opts);
    }
    return ordered.map(match).paginate(opts);
  }

  // N'appliquer en complément que les conditions qui ne figurent pas dans l'index
  // de tri. Un filtre simple ne doit pas diviser la page dès la première ligne rejetée.
  let rows = ordered;
  if (!lengthIndex && (min > 1 || maxChapters !== undefined)) {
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
  if (webtoon && (filters.minPages !== undefined || filters.maxPages !== undefined)) {
    return { page: [], isDone: true, continueCursor: "[]" };
  }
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
