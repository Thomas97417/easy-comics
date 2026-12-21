import { useEffect } from "react";
import { useRouteList } from "@/hooks/use-route-list";
import { featuredSeries, recentSeries } from "@/lib/comic/route-lists";
import { type FormatFilter, seriesCatalogArgs, type SeriesSort, type TagFilter } from "@/lib/comic/series-sort";
import { useCatalogHighlights } from "./use-catalog-highlights";

export function useSeriesCatalog(enabled: boolean, sort: SeriesSort, tags: TagFilter[] = [], format?: FormatFilter) {
  const args = seriesCatalogArgs(sort, tags, format);
  const catalog = useRouteList(recentSeries, enabled ? args.catalog : "skip");
  const latest = useRouteList(featuredSeries, enabled && args.featured ? args.featured : "skip");
  const source = args.featured ? latest : catalog;
  const { status, results, loadMore } = latest;
  // La limite de lectures peut couper une page avant la première nouveauté autorisée.
  const incomplete = !!args.featured?.excludedTags && status === "CanLoadMore" && results.length < featuredSeries.numItems;
  useEffect(() => {
    if (incomplete) loadMore();
  }, [incomplete, loadMore]);
  const highlights = useCatalogHighlights(enabled ? source : null, format, args.catalog.excludedTags);
  return { ...catalog, ...highlights };
}
