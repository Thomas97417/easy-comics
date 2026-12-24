import type { SeriesCriteria } from "@my-better-t-app/backend/series-tags";
import type { PaginationStatus } from "convex/react";
import { useState } from "react";
import { featuredSeries } from "@/lib/comic/route-lists";
import type { FormatFilter } from "@/lib/comic/series-sort";
import type { RecentChapterData, SeriesCardData } from "../comic-cards";

// Conserver la dernière sélection à la une, sauf si les exclusions changent.
export function useCatalogHighlights<T extends SeriesCardData | RecentChapterData>(
  source: { results: T[]; status: PaginationStatus } | null, format?: FormatFilter, excludedTags?: string[], criteria?: SeriesCriteria,
) {
  const exclusions = JSON.stringify([excludedTags, criteria]);
  const [saved, setLast] = useState<{ format?: FormatFilter; exclusions?: string; featured: T[] } | null>(null);
  const last = saved?.exclusions === exclusions ? saved : null;
  const featured = source?.results.slice(0, featuredSeries.numItems) ?? [];
  const loading = !!source && !featured.length && source.status !== "Exhausted";
  if ((!source || (loading && !last)) && saved) setLast(null);
  if (source && !loading && (!last || last.format !== format || last.featured.length !== featured.length
    || featured.some((item, index) => item._id !== last.featured[index]._id))) {
    setLast({ format, exclusions, featured });
  }
  return {
    featured: loading && last ? last.featured : featured,
    loadingFeatured: loading && !last,
    refreshingFeatured: loading && !!last && last.format !== format,
  };
}
