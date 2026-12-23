import { seriesStatuses, validChapterRange, type SeriesCriteria, type SeriesStatus } from "@my-better-t-app/backend/series-tags";
import { comicChapters } from "./format";

export type SeriesCriteriaSearch = { statut?: SeriesStatus; minChapitres?: number; maxChapitres?: number };

export function chapterBound(value: unknown) {
  const parsed = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  return typeof parsed === "number" && Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined;
}

export function parseSeriesCriteria({ statut, minChapitres, maxChapitres }: Record<string, unknown>): SeriesCriteria {
  const releaseStatus = seriesStatuses.find(status => status === statut);
  const minChapters = chapterBound(minChapitres);
  const maxChapters = chapterBound(maxChapitres);
  const range = validChapterRange({ minChapters, maxChapters });
  return {
    ...(releaseStatus && { releaseStatus }),
    ...(range && minChapters && { minChapters }),
    ...(range && maxChapters && { maxChapters }),
  };
}

export function criteriaSearch({ releaseStatus, minChapters, maxChapters }: SeriesCriteria): SeriesCriteriaSearch {
  return {
    ...(releaseStatus && { statut: releaseStatus }),
    ...(minChapters && { minChapitres: minChapters }),
    ...(maxChapters && { maxChapitres: maxChapters }),
  };
}

export function chapterRangeLabel({ minChapters: min, maxChapters: max }: SeriesCriteria) {
  if (min && max) return min === max ? comicChapters(min) : `${min} à ${max} chapitres`;
  if (min) return `Au moins ${comicChapters(min)}`;
  if (max) return `Jusqu’à ${comicChapters(max)}`;
}
