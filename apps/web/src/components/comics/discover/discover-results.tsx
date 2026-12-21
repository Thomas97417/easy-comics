import type { PaginationStatus } from "convex/react";
import { useCallback, useContext, useEffect, useLayoutEffect, useState } from "react";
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
  tagFilter: string;
  hasFeature: boolean;
  layout: CollectionLayout;
  results: (SeriesCardData | RecentChapterData)[];
  status: PaginationStatus;
  loadMore: () => void;
};

// Conserver le dernier affichage complet, même vide, tant que les nouveaux tags
// n’ont pas rempli la grille. Une pagination du même filtre reste progressive.
function usePreviousSeries({ series, tagFilter, results }: Props, count: number, pending: boolean) {
  const [previous, setPrevious] = useState<{ tagFilter: string; results: Props["results"]; count: number } | null>(null);
  if (!series) return null;
  if (pending) return count && previous?.tagFilter === tagFilter ? null : previous;
  if (previous?.results !== results || previous.count !== count || previous.tagFilter !== tagFilter) {
    setPrevious({ tagFilter, results, count });
  }
  return null;
}

export function DiscoverResults(props: Props) {
  const { series, tagFilter, hasFeature, layout, results, status, loadMore } = props;
  const grid = layout === "grid";
  const measure = useCallback((element: HTMLDivElement) => {
    if (!grid) return 0;
    const tracks = window.getComputedStyle(element).gridTemplateColumns;
    return tracks && tracks !== "none" ? tracks.split(" ").length : 0;
  }, [grid]);
  const [ref, columns] = useResizeMeasurement(measure, 0);
  const visit = useContext(DiscoverVisitContext);
  // Réinitialiser les rangées du nouveau filtre sans démonter la grille ni ses images.
  const initialPage = { tagFilter, restoredCount: visit?.visible ?? 0, extraRows: 0 };
  const [page, setPage] = useState(initialPage);
  if (page.tagFilter !== tagFilter) setPage(initialPage);
  const { restoredCount, extraRows } = page;
  // Avant la mesure (SSR) et en liste, conserver la pagination de Convex.
  const initialRows = columns ? Math.max(2, Math.ceil(Math.max(6, restoredCount) / columns)) : 0;
  const limit = grid ? (initialRows + extraRows) * columns : 0;
  const count = limit ? Math.min(limit, results.length) : results.length;
  const missing = status === "Exhausted" ? 0 : Math.max(0, limit - results.length);
  const pending = status !== "Exhausted" && (!results.length || missing > 0);
  const previous = usePreviousSeries(props, count, pending);
  const displayed = previous ?? { tagFilter, results, count };
  const visible = displayed.results.slice(0, displayed.count);
  const empty = displayed.tagFilter && !visible.length && (previous || status === "Exhausted");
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
      {hasFeature && empty && (
        <p role="status" className="rounded-lg border bg-muted/40 px-4 py-10 text-center text-sm text-muted-foreground">
          Aucune série ne correspond à votre sélection. Essayez de retirer un tag.
        </p>
      )}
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
