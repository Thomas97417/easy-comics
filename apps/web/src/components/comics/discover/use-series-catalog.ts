import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useQueries, type PaginatedQueryItem } from "convex/react";
import { useEffect, useMemo, useState } from "react";
import { useRouteList } from "@/hooks/use-route-list";
import { recentSeries } from "@/lib/comic/route-lists";
import { sortSeries, type SeriesSort } from "@/lib/comic/series-sort";

type Series = PaginatedQueryItem<typeof recentSeries.query>;

// Les anciens déploiements ne renvoient le compteur que sur la fiche de la série.
function useSeriesViews(items: Series[]) {
  const missing = items.filter((item) => item.viewCount === undefined).map((item) => item._id);
  const requests = useMemo(() => Object.fromEntries(missing.map((seriesId) => [
    seriesId, { query: api.comicSeries.get, args: { seriesId } },
  ])), [JSON.stringify(missing)]);
  const details = useQueries(requests);
  return items.flatMap((item) => {
    if (item.viewCount !== undefined) return [item];
    const detail = details[item._id];
    if (detail instanceof Error) throw detail;
    return detail === null ? [] : [{ ...item, viewCount: detail?.viewCount }];
  });
}

export function useSeriesCatalog(enabled: boolean, sort: SeriesSort) {
  const { results, status, loadMore } = useRouteList(recentSeries, enabled ? {} : "skip");
  const [page, setPage] = useState({ sort, limit: recentSeries.numItems });
  if (page.sort !== sort) setPage({ sort, limit: recentSeries.numItems });

  // La liste arrive du plus récent au plus ancien. Les autres tris doivent
  // prendre en compte les pages suivantes avant d’afficher les premiers résultats.
  const needsAll = enabled && sort !== "recentes";
  useEffect(() => {
    if (needsAll && status === "CanLoadMore") loadMore();
  }, [needsAll, status, loadMore]);
  const byViews = sort === "vues";
  const pendingPages = needsAll && status !== "Exhausted";
  const ordered = byViews || pendingPages ? results : sortSeries(results, sort);
  const withViews = useSeriesViews(byViews ? results : ordered.slice(0, page.limit));
  const pending = pendingPages || (byViews && withViews.some((item) => item.viewCount === undefined));
  const visible = byViews ? sortSeries(withViews, sort).slice(0, page.limit) : withViews;
  const more = results.length > page.limit;

  return {
    featured: results.slice(0, 3),
    loadingFeatured: status === "LoadingFirstPage",
    results: pending ? [] : visible,
    status: pending ? "LoadingFirstPage" as const : more ? "CanLoadMore" as const : status,
    loadMore() {
      if (!more) loadMore();
      setPage({ sort, limit: page.limit + recentSeries.numItems });
    },
  };
}
