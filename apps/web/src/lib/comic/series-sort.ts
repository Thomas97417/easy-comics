import type { api } from "@my-better-t-app/backend/convex/_generated/api";
import { isSeriesTag, maxSeriesTags, type SeriesTag } from "@my-better-t-app/backend/series-tags";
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

export function parseSeriesTags(value: unknown): SeriesTag[] {
  if (typeof value !== "string") return [];
  return [...new Set(value.split(",").filter(isSeriesTag))].slice(0, maxSeriesTags);
}

export type FormatFilter = "webtoon" | "planches";
export function formatArgs(format?: FormatFilter) {
  return format ? { webtoon: format === "webtoon" } : {};
}

export function seriesListArgs(sort: SeriesSort = "recentes", tags: SeriesTag[] = []) {
  return {
    ...(sort !== "recentes" && { sort }),
    ...(tags.length > 0 && { tags }),
  };
}
