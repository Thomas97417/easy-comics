import type { PaginationStatus } from "convex/react";
import { useCallback, useContext, useEffect, useLayoutEffect, useState, type ReactElement } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { useResizeMeasurement } from "@/hooks/use-resize-measurement";
import { cn } from "@/lib/utils";
import { RecentChapterCard, type RecentChapterData, type SeriesCardData } from "../comic-cards";
import { ComicLoadMore } from "../comic-layout";
import { comicList } from "../comic-list-row";
import type { CollectionLayout } from "../layout-toggle";
import { publicationPortraitFrame } from "../publication-portrait";
import { DiscoverSeriesCard } from "./discover-series-card";
import { DiscoverVisitContext } from "./use-discover-visit";

const chapterGrid = "grid grid-cols-2 items-start gap-x-4 gap-y-6 sm:grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] sm:gap-x-5 sm:gap-y-8";
const seriesGrid = "grid grid-cols-2 items-start gap-x-3 gap-y-6 min-[34rem]:grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] sm:gap-x-4 sm:gap-y-7";

type Props = {
  series: boolean;
  queryKey: string;
  emptyState: ReactElement | null;
  layout: CollectionLayout;
  results: (SeriesCardData | RecentChapterData)[];
  status: PaginationStatus;
  loadMore: () => void;
};

type ResultPage = Pick<Props, "queryKey" | "results" | "emptyState"> & { count: number };

// Conserver le dernier affichage complet, même vide, pendant un changement de
// tri ou de filtre. La pagination de la même requête reste progressive.
function usePreviousPage({ queryKey, results, emptyState }: Props, count: number, pending: boolean) {
  const [previous, setPrevious] = useState<ResultPage | null>(null);
  if (pending) return count > 0 && previous?.queryKey === queryKey ? null : previous;
  if (previous?.results !== results || previous.count !== count ||
    previous.queryKey !== queryKey || previous.emptyState !== emptyState) {
    setPrevious({ queryKey, results, count, emptyState });
  }
  return null;
}

export function DiscoverResults(props: Props) {
  const { series, queryKey, emptyState, layout, results, status, loadMore } = props;
  const grid = layout === "grid";
  const measure = useCallback((element: HTMLDivElement) => {
    if (!grid) return 0;
    const tracks = window.getComputedStyle(element).gridTemplateColumns;
    return tracks && tracks !== "none" ? tracks.split(" ").length : 0;
  }, [grid]);
  const [ref, columns] = useResizeMeasurement(measure, 0);
  const visit = useContext(DiscoverVisitContext);
  // Réinitialiser les rangées du nouveau filtre sans démonter la grille ni ses images.
  const initialPage = { queryKey, restoredCount: visit?.visible ?? 0, extraRows: 0 };
  const [page, setPage] = useState(initialPage);
  if (page.queryKey !== queryKey) setPage(initialPage);
  const { restoredCount, extraRows } = page;
  // Avant la mesure (SSR) et en liste, conserver la pagination de Convex.
  const initialRows = columns ? Math.max(2, Math.ceil(Math.max(6, restoredCount) / columns)) : 0;
  const limit = grid ? (initialRows + extraRows) * columns : 0;
  const count = limit ? Math.min(limit, results.length) : results.length;
  const missing = status === "Exhausted" ? 0 : Math.max(0, limit - results.length);
  // Le carrousel peut répondre après la liste et détermine le message à afficher à vide.
  const pending = missing > 0 || (!count && (status !== "Exhausted" || !emptyState));
  const previous = usePreviousPage(props, count, pending);
  const displayed = previous ?? { results, count, emptyState };
  const visible = displayed.results.slice(0, displayed.count);
  useLayoutEffect(() => {
    if (visit && limit && !previous) visit.visible = count;
  }, [visit, limit, count, previous]);

  // Le filtrage par série peut laisser une page partielle ou même vide.
  const needsPage = status === "CanLoadMore" && pending;
  useEffect(() => {
    if (needsPage) loadMore();
  }, [needsPage, loadMore]);

  const buffered = results.length > count;
  const buttonStatus = buffered ? "CanLoadMore" : needsPage ? "LoadingMore" : status;
  const initialCount = limit || (grid && !series ? 7 : 4);
  const placeholders = previous ? 0 : status === "LoadingFirstPage" ? initialCount : missing;
  const showMore = () => setPage(current => ({ ...current, extraRows: current.extraRows + 2 }));

  return (
    <>
      {!visible.length && (previous || status === "Exhausted") && displayed.emptyState}
      <div
        ref={ref} data-discover-results="" aria-busy={!!previous || placeholders > 0} inert={!!previous}
        className={cn(grid ? (series ? seriesGrid : chapterGrid) : comicList,
          previous && "opacity-60 transition-opacity delay-300 motion-reduce:duration-0")}
      >
        {visible.map((item) => (
          "chapterCount" in item
            ? <DiscoverSeriesCard key={item._id} series={item} layout={layout} />
            : <RecentChapterCard key={item.series?._id ?? item._id} chapter={item} layout={layout} variant="discover" />
        ))}
        {placeholders > 0 && <CatalogLoading grid={grid} series={series} count={placeholders} />}
      </div>
      {!previous && <ComicLoadMore status={buttonStatus} onMore={limit ? showMore : loadMore} />}
    </>
  );
}

function CatalogLoading({ grid, series, count }: { grid: boolean; series: boolean; count: number }) {
  if (!grid) {
    return Array.from({ length: count }, (_, index) => (
      <Skeleton key={index} aria-hidden="true" className="h-52 rounded-xl motion-reduce:animate-none lg:h-48" />
    ));
  }
  return Array.from({ length: count }, (_, index) => (
    <div key={index} aria-hidden="true">
      <Skeleton className={cn(publicationPortraitFrame, "motion-reduce:animate-none")} />
      <Skeleton className="mx-auto mt-2 h-4 w-2/3 rounded-sm motion-reduce:animate-none" />
      <Skeleton className={cn("mx-auto mt-1.5 h-2.5 rounded-sm motion-reduce:animate-none", series ? "w-1/2" : "w-1/4")} />
    </div>
  ));
}
