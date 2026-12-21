import type { PaginationStatus } from "convex/react";
import { useState } from "react";
import { featuredSeries } from "@/lib/comic/route-lists";
import type { FormatFilter } from "@/lib/comic/series-sort";
import type { RecentChapterData, SeriesCardData } from "../comic-cards";

// Conserver la dernière sélection à la une, même vide. Un changement de format
// suspend ses liens, tandis qu’un tri ou un tag ne change pas les nouveautés.
export function useCatalogHighlights<T extends SeriesCardData | RecentChapterData>(
  source: { results: T[]; status: PaginationStatus } | null, format?: FormatFilter,
) {
  const [last, setLast] = useState<{ format?: FormatFilter; featured: T[] } | null>(null);
  const featured = source?.results.slice(0, featuredSeries.numItems) ?? [];
  const loading = !!source && !featured.length && source.status !== "Exhausted";
  if (!source && last) setLast(null);
  if (source && !loading && (!last || last.format !== format || last.featured.length !== featured.length
    || featured.some((item, index) => item._id !== last.featured[index]._id))) {
    setLast({ format, featured });
  }
  return {
    featured: loading && last ? last.featured : featured,
    loadingFeatured: loading && !last,
    refreshingFeatured: loading && !!last && last.format !== format,
  };
}
