import type { api } from "@my-better-t-app/backend/convex/_generated/api";
import { isSeriesTag, type SeriesCriteria, type SeriesTag } from "@my-better-t-app/backend/series-tags";
import type { FunctionArgs } from "convex/server";

export type SeriesSort = NonNullable<FunctionArgs<typeof api.comicSeries.list>["sort"]>;

export const seriesSortLabels = {
  recentes: "Plus récentes",
  anciennes: "Plus anciennes",
  vues: "Plus vues",
  suivies: "Plus suivies",
  chapitres: "Plus de chapitres",
  titre: "Titre de A à Z",
} satisfies Record<SeriesSort, string>;

export function isSeriesSort(value: unknown): value is SeriesSort {
  return typeof value === "string" && Object.hasOwn(seriesSortLabels, value);
}

// Garder l'ordre des pastilles et les liens existants. Seules les exclusions
// portent un préfixe, par exemple « Action,-Horreur ».
export type TagFilter = SeriesTag | `-${SeriesTag}`;

export function parseSeriesTags(value: unknown): TagFilter[] {
  if (typeof value !== "string") return [];
  const filters = new Map<SeriesTag, TagFilter>();
  for (const token of value.split(",")) {
    const excluded = token.startsWith("-");
    const tag = excluded ? token.slice(1) : token;
    if (isSeriesTag(tag)) filters.set(tag, excluded ? `-${tag}` : tag);
  }
  return [...filters.values()];
}

export function cycleTag(filters: TagFilter[], tag: SeriesTag): TagFilter[] {
  const excluded: TagFilter = `-${tag}`;
  if (filters.includes(excluded)) return filters.filter(item => item !== excluded);
  if (filters.includes(tag)) return filters.map(item => item === tag ? excluded : item);
  return [...filters, tag];
}

export type FormatFilter = "webtoon" | "planches";

export function matchesReadingFormat(item: { webtoon?: boolean }, format?: FormatFilter) {
  return !format || !!item.webtoon === (format === "webtoon");
}

export function formatArgs(format?: FormatFilter) {
  return format ? { webtoon: format === "webtoon" } : {};
}

export function seriesFilterArgs(filters: TagFilter[], format?: FormatFilter, criteria: SeriesCriteria = {}) {
  const tags = filters.filter(isSeriesTag);
  const excludedTags = filters.filter(tag => tag.startsWith("-")).map(tag => tag.slice(1));
  return {
    ...criteria,
    ...formatArgs(format),
    ...(tags.length > 0 && { tags }),
    ...(excludedTags.length > 0 && { excludedTags }),
  };
}

export type SeriesFilters = ReturnType<typeof seriesFilterArgs>;

// Une sélection mobile peut restreindre les résultats déjà chargés, ou au contraire les élargir.
export function coversSeriesFilters(loaded: SeriesFilters, requested: SeriesFilters) {
  return (loaded.webtoon === undefined || loaded.webtoon === requested.webtoon) &&
    (!loaded.releaseStatus || loaded.releaseStatus === requested.releaseStatus) &&
    (loaded.minChapters ?? 1) <= (requested.minChapters ?? 1) &&
    (loaded.maxChapters ?? Infinity) >= (requested.maxChapters ?? Infinity) &&
    (loaded.minPages ?? 0) <= (requested.minPages ?? 0) &&
    (loaded.maxPages ?? Infinity) >= (requested.maxPages ?? Infinity) &&
    !loaded.tags?.some(tag => !requested.tags?.includes(tag)) &&
    !loaded.excludedTags?.some(tag => !requested.excludedTags?.includes(tag));
}

export function seriesCatalogArgs(sort: SeriesSort = "recentes", filters: TagFilter[] = [], format?: FormatFilter, criteria?: SeriesCriteria) {
  const { tags, ...featured } = seriesFilterArgs(filters, format, criteria);
  // Les nouveautés restent indépendantes du tri et des tags requis, mais
  // une série exclue ne doit pas non plus apparaître à la une.
  const catalog = {
    ...(sort !== "recentes" && { sort }),
    ...(tags && { tags }),
    ...featured,
  };
  return { catalog, featured: catalog.sort || catalog.tags ? featured : undefined };
}
