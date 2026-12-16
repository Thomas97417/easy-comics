import type { SeriesTag } from "@my-better-t-app/backend/series-tags";
import { useState } from "react";
import { useRouteList } from "@/hooks/use-route-list";
import { featuredSeries, recentSeries } from "@/lib/comic/route-lists";
import { formatArgs, type FormatFilter, seriesListArgs, type SeriesSort } from "@/lib/comic/series-sort";

export function useSeriesCatalog(enabled: boolean, sort: SeriesSort, tags: SeriesTag[] = [], format?: FormatFilter) {
  const args = { ...seriesListArgs(sort, tags), ...formatArgs(format) };
  const catalog = useRouteList(recentSeries, enabled ? args : "skip");
  // Seul le catalogue sans filtre ni tri fournit déjà les trois nouveautés du carrousel.
  const separateFeatured = !!(args.sort || args.tags);
  const latest = useRouteList(featuredSeries, enabled && separateFeatured ? formatArgs(format) : "skip");
  const source = separateFeatured ? latest : catalog;
  const loading = source.status === "LoadingFirstPage";
  const featured = source.results.slice(0, featuredSeries.numItems);
  // Le tri et les tags conservent les nouveautés à la une tant que le format reste le même.
  const [{ format: previousFormat, featured: previous }, setPrevious] = useState({ format, featured });
  const changed = featured.length !== previous.length || featured.some((item, i) => item._id !== previous[i]?._id);
  if (format !== previousFormat || (changed && (!enabled || !loading))) setPrevious({ format, featured });
  return {
    ...catalog,
    featured: loading ? previous : featured,
    loadingFeatured: loading && !previous.length,
  };
}
