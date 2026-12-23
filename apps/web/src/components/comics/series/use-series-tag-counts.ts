import type { SeriesTag } from "@my-better-t-app/backend/series-tags";
import type { PaginationStatus } from "convex/react";
import { createContext, useContext, useState } from "react";
import { useCompleteRouteList } from "@/hooks/use-route-list";
import { seriesTagCounts } from "@/lib/comic/route-lists";
import { coversSeriesFilters, filterSeries, type SeriesFilters } from "@/lib/comic/series-sort";
import type { SeriesCardData } from "../comic-cards";

export type TagCounts = ReadonlyMap<SeriesTag, number>;
type TagSource = { filters: SeriesFilters; results: SeriesCardData[]; status: PaginationStatus };
export const SeriesTagSourceContext = createContext<TagSource | null>(null);

export function useSeriesTagCounts(args: SeriesFilters | "skip"): TagCounts | undefined {
  const source = useContext(SeriesTagSourceContext);
  // Attendre la première page avant de demander un décompte en plus des cartes.
  const covered = source && args !== "skip" && coversSeriesFilters(source.filters, args);
  const local = covered && source.status === "Exhausted";
  // Garder l'abonnement global déjà ouvert pendant un changement de tri ou le retrait du dernier tag.
  const [keepUsage, setKeepUsage] = useState(false);
  const waiting = covered && source.status === "LoadingFirstPage" && !keepUsage;
  const query = local || waiting ? "skip" : args;
  const usage = !!source && query !== "skip" && !query.tags && !query.excludedTags && query.webtoon === undefined;
  if (usage !== keepUsage) setKeepUsage(usage);
  const rows = useCompleteRouteList(seriesTagCounts, query);
  const counts = new Map<SeriesTag, number>();
  if (local) {
    for (const card of filterSeries(source.results, args)) {
      for (const tag of new Set(card.tags)) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  } else if (rows) {
    for (const { tag, count } of rows) counts.set(tag, (counts.get(tag) ?? 0) + count);
  } else return;
  return counts;
}
