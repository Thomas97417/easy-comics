import type { PaginationStatus } from "convex/react";
import { useCallback, useContext, useEffect, useLayoutEffect, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { useResizeMeasurement } from "@/hooks/use-resize-measurement";
import { cn } from "@/lib/utils";
import { RecentChapterCard, type RecentChapterData, type SeriesCardData } from "../comic-cards";
import { ComicLoadMore } from "../comic-layout";
import { comicList } from "../comic-list-row";
import type { CollectionLayout } from "../layout-toggle";
import { publicationPortraitFrame, seriesPortraitFrame } from "../publication-portrait";
import { DiscoverSeriesCard } from "./discover-series-card";
import { DiscoverVisitContext } from "./use-discover-visit";

const chapterGrid = "grid grid-cols-2 items-start gap-x-4 gap-y-6 sm:grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] sm:gap-x-5 sm:gap-y-8";
const seriesGrid = "grid grid-cols-2 items-start gap-x-3 gap-y-7 sm:gap-x-5 sm:gap-y-9 md:grid-cols-3 lg:grid-cols-4";

type Props = {
  series: boolean;
  layout: CollectionLayout;
  results: (SeriesCardData | RecentChapterData)[];
  status: PaginationStatus;
  loadMore: () => void;
};

export function DiscoverResults({ series, layout, results, status, loadMore }: Props) {
  const grid = layout === "grid";
  const measure = useCallback((element: HTMLDivElement) => {
    if (!grid) return 0;
    const tracks = window.getComputedStyle(element).gridTemplateColumns;
    return tracks && tracks !== "none" ? tracks.split(" ").length : 0;
  }, [grid]);
  const [ref, columns] = useResizeMeasurement(measure, 0);
  const visit = useContext(DiscoverVisitContext);
  const [restoredCount] = useState(visit?.visible ?? 0);
  const [extraRows, setExtraRows] = useState(0);
  // Avant la mesure (SSR) et en liste, conserver la pagination de Convex.
  const initialRows = columns ? Math.max(2, Math.ceil(Math.max(6, restoredCount) / columns)) : 0;
  const limit = grid ? (initialRows + extraRows) * columns : 0;
  const visible = limit ? results.slice(0, limit) : results;
  useLayoutEffect(() => {
    if (visit && limit) visit.visible = visible.length;
  }, [visit, limit, visible.length]);
  const missing = status === "Exhausted" ? 0 : Math.max(0, limit - results.length);

  // Le filtrage par série peut laisser une page partielle ou même vide.
  const needsPage = status === "CanLoadMore" && (missing > 0 || !results.length);
  useEffect(() => {
    if (needsPage) loadMore();
  }, [needsPage, loadMore]);

  const buffered = results.length > visible.length;
  const buttonStatus = buffered ? "CanLoadMore" : needsPage ? "LoadingMore" : status;
  const initialCount = limit || (grid && !series ? 7 : 4);
  const placeholders = status === "LoadingFirstPage" ? initialCount : missing;

  return (
    <>
      <div ref={ref} data-discover-results="" aria-busy={placeholders > 0} className={grid ? (series ? seriesGrid : chapterGrid) : comicList}>
        {visible.map((item) => (
          "chapterCount" in item
            ? <DiscoverSeriesCard key={item._id} series={item} layout={layout} />
            : <RecentChapterCard key={item.series?._id ?? item._id} chapter={item} layout={layout} variant="discover" />
        ))}
        {placeholders > 0 && <CatalogLoading grid={grid} series={series} count={placeholders} />}
      </div>
      <ComicLoadMore status={buttonStatus} onMore={limit ? () => setExtraRows((rows) => rows + 2) : loadMore} />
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
      <Skeleton className={cn(series ? seriesPortraitFrame : publicationPortraitFrame, "motion-reduce:animate-none")} />
      <Skeleton className="mx-auto mt-2 h-4 w-2/3 rounded-sm motion-reduce:animate-none" />
      <Skeleton className={cn("mx-auto mt-1.5 h-2.5 rounded-sm motion-reduce:animate-none", series ? "w-1/2" : "w-1/4")} />
    </div>
  ));
}
