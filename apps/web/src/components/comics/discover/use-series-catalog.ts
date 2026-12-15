import { useState } from "react";
import { useRouteList } from "@/hooks/use-route-list";
import { featuredSeries, recentSeries } from "@/lib/comic/route-lists";
import type { SeriesSort } from "@/lib/comic/series-sort";

export function useSeriesCatalog(enabled: boolean, sort: SeriesSort) {
  const recent = sort === "recentes";
  const catalog = useRouteList(recentSeries, enabled ? (recent ? {} : { sort }) : "skip");
  // Le tri par défaut fournit déjà les trois nouveautés du carrousel.
  const latest = useRouteList(featuredSeries, enabled && !recent ? {} : "skip");
  const source = recent ? catalog : latest;
  const loading = source.status === "LoadingFirstPage";
  const featured = source.results.slice(0, featuredSeries.numItems);
  // Garder le carrousel monté quand ses trois séries passent d’une requête à l’autre.
  const [previous, setPrevious] = useState(featured);
  const changed = featured.length !== previous.length || featured.some((item, i) => item._id !== previous[i]?._id);
  if (changed && (!enabled || !loading)) setPrevious(featured);
  return {
    ...catalog,
    featured: loading ? previous : featured,
    loadingFeatured: loading && !previous.length,
  };
}
