import { seriesStatuses, validRange, type SeriesCriteria, type SeriesStatus } from "@my-better-t-app/backend/series-tags";
import { comicChapters, comicPages } from "./format";

export type SeriesCriteriaSearch = { statut?: SeriesStatus; minChapitres?: number; maxChapitres?: number; minPages?: number; maxPages?: number };

export function positiveBound(value: unknown) {
  const parsed = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  return typeof parsed === "number" && Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined;
}

export function parseSeriesCriteria({ statut, minChapitres, maxChapitres, minPages: from, maxPages: to }: Record<string, unknown>): SeriesCriteria {
  const releaseStatus = seriesStatuses.find(status => status === statut);
  const minChapters = positiveBound(minChapitres);
  const maxChapters = positiveBound(maxChapitres);
  const minPages = positiveBound(from);
  const maxPages = positiveBound(to);
  const range = validRange(minChapters, maxChapters);
  const pages = validRange(minPages, maxPages);
  return {
    ...(releaseStatus && { releaseStatus }),
    ...(range && minChapters && { minChapters }),
    ...(range && maxChapters && { maxChapters }),
    ...(pages && minPages && { minPages }),
    ...(pages && maxPages && { maxPages }),
  };
}

export function criteriaSearch({ releaseStatus, minChapters, maxChapters, minPages, maxPages }: SeriesCriteria): SeriesCriteriaSearch {
  return {
    ...(releaseStatus && { statut: releaseStatus }),
    ...(minChapters && { minChapitres: minChapters }),
    ...(maxChapters && { maxChapitres: maxChapters }),
    ...(minPages && { minPages }),
    ...(maxPages && { maxPages }),
  };
}

export function chapterRangeLabel({ minChapters: min, maxChapters: max }: SeriesCriteria) {
  if (min && max) return min === max ? comicChapters(min) : `${min} à ${max} chapitres`;
  if (min) return `Au moins ${comicChapters(min)}`;
  if (max) return `Jusqu’à ${comicChapters(max)}`;
}

export function pageRangeLabel({ minPages: min, maxPages: max }: SeriesCriteria) {
  if (min && max) return min === max ? comicPages(min) : `${min} à ${max} pages`;
  if (min) return `Au moins ${comicPages(min)}`;
  if (max) return `Jusqu’à ${comicPages(max)}`;
}
