import { countSeriesTags, hasSeriesCriteria, type SeriesCriteria, type SeriesTag } from "@my-better-t-app/backend/series-tags";
import type { PaginationStatus } from "convex/react";
import { createContext, useContext, useState } from "react";
import { useCompleteRouteList } from "@/hooks/use-route-list";
import { recentSeries, seriesTagCombinations, seriesTagCounts } from "@/lib/comic/route-lists";
import { coversSeriesFilters, type SeriesFilters } from "@/lib/comic/series-sort";
import type { SeriesCardData } from "../comic-cards";

export type TagCounts = ReadonlyMap<SeriesTag, number>;
type TagSource = { filters: SeriesFilters; criteria: SeriesCriteria; results: SeriesCardData[]; status: PaginationStatus };
export const SeriesTagSourceContext = createContext<TagSource | null>(null);

export function useDiscoverTagCounts(selection: SeriesFilters) {
  const source = useContext(SeriesTagSourceContext);
  const filters = { ...selection, ...source?.criteria };
  const unfiltered = source && coversSeriesFilters(source.filters, {});
  const complete = unfiltered && source.status === "Exhausted" && source.results.length <= recentSeries.numItems;
  // Garder les mêmes pages pendant les changements de filtre, de tri et de format.
  const [subscribed, setSubscribed] = useState(false);
  const waiting = unfiltered && source.status === "LoadingFirstPage" && !subscribed;
  const subscribe = !complete && !waiting;
  if (subscribe !== subscribed) setSubscribed(subscribe);
  const groups = useCompleteRouteList(seriesTagCombinations, subscribe ? {} : "skip");
  const rows = complete ? source.results : groups;
  if (!rows) return;
  const usage = countSeriesTags(rows);
  if (!filters.tags && !filters.excludedTags && filters.webtoon === undefined && !hasSeriesCriteria(filters)) return { usage, matches: usage };
  const covered = source?.status === "Exhausted" && coversSeriesFilters(source.filters, filters);
  return { usage, matches: countSeriesTags(covered ? source.results : rows, filters) };
}

// N’abonner la recherche aux mêmes groupes que Découvrir qu’après une sélection.
// Les tags suivants et la saisie ne changent pas les arguments de cet abonnement.
export function useSeriesTagCounts(active: boolean, filters?: SeriesFilters): TagCounts | undefined {
  const rows = useCompleteRouteList(seriesTagCounts, active && !filters ? {} : "skip");
  const groups = useCompleteRouteList(seriesTagCombinations, active && filters ? {} : "skip");
  if (filters) return groups && countSeriesTags(groups, filters);
  if (!rows) return;
  const counts = new Map<SeriesTag, number>();
  for (const { tag, count } of rows) counts.set(tag, (counts.get(tag) ?? 0) + count);
  return counts;
}
