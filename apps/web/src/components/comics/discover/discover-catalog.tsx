import { Skeleton } from "@/components/ui/skeleton";
import { useRouteList } from "@/hooks/use-route-list";
import { recentChapters } from "@/lib/comic/route-lists";
import type { SeriesSort } from "@/lib/comic/series-sort";
import { cn } from "@/lib/utils";
import { RecentChapterCard } from "../comic-cards";
import { ComicLoadMore } from "../comic-layout";
import { LayoutToggle, type CollectionLayout } from "../layout-toggle";
import { publicationPortraitFrame, seriesPortraitFrame } from "../publication-portrait";
import { DiscoverFeatureLoading } from "./discover-feature";
import { DiscoverFeatureCarousel } from "./discover-feature-carousel";
import { DiscoverSeriesCard } from "./discover-series-card";
import { SeriesSortMenu } from "./series-sort-menu";
import { useSeriesCatalog } from "./use-series-catalog";

const chapterGrid = "grid grid-cols-2 items-start gap-x-4 gap-y-6 sm:grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] sm:gap-x-5 sm:gap-y-8";
const seriesGrid = "grid grid-cols-2 items-start gap-x-3 gap-y-7 sm:gap-x-5 sm:gap-y-9 md:grid-cols-3 lg:grid-cols-4";

export function DiscoverCatalog({ series, sort = "recentes", layout, onLayoutChange }: {
  series: boolean;
  sort?: SeriesSort;
  layout: CollectionLayout;
  onLayoutChange: (layout: CollectionLayout) => void;
}) {
  const chapters = useRouteList(recentChapters, series ? "skip" : {});
  const catalog = useSeriesCatalog(series, sort);
  const { results, status, loadMore } = series ? catalog : chapters;
  const loading = status === "LoadingFirstPage";
  const loadingFeatured = series ? catalog.loadingFeatured : loading;
  const featured = series ? catalog.featured : chapters.results.slice(0, 3);
  const grid = layout === "grid";
  const listing = grid ? (series ? seriesGrid : chapterGrid) : cn("grid", series ? "gap-5" : "gap-3");

  return (
    <>
      {loadingFeatured ? <DiscoverFeatureLoading series={series} /> : (
        <DiscoverFeatureCarousel key={series ? "series" : "chapters"} items={featured} series={series} />
      )}
      {(results.length > 0 || status !== "Exhausted") && (
        <section aria-labelledby="discover-list-title" aria-busy={loading} className="mt-8 sm:mt-11">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 sm:mb-5">
            <h2 id="discover-list-title" className="comic-type section-title text-[clamp(1.5rem,3.8vw,2.65rem)]">
              {series ? "Séries à suivre" : "Derniers chapitres"}
            </h2>
            {!loadingFeatured && (
              <div className={cn("ml-auto flex items-center gap-2", series && "max-sm:w-full")}>
                {series && <SeriesSortMenu sort={sort} />}
                <div className="rounded-lg border bg-card p-1">
                  <LayoutToggle label={series ? "Affichage des séries" : "Affichage des chapitres"} value={layout} onChange={onLayoutChange} />
                </div>
              </div>
            )}
          </div>
          <div className={listing}>
            {loading ? <CatalogLoading grid={grid} series={series} /> : results.map((item) => (
              "chapterCount" in item
                ? <DiscoverSeriesCard key={item._id} series={item} layout={layout} />
                : <RecentChapterCard key={item.series?._id ?? item._id} chapter={item} layout={layout} variant="discover" />
            ))}
          </div>
          <ComicLoadMore status={status} onMore={loadMore} />
        </section>
      )}
    </>
  );
}

function CatalogLoading({ grid, series }: { grid: boolean; series: boolean }) {
  if (!grid) {
    return Array.from({ length: 4 }, (_, index) => (
      <Skeleton key={index} aria-hidden="true" className={cn("rounded-xl motion-reduce:animate-none", series ? "h-36 sm:h-44" : "h-28")} />
    ));
  }
  return Array.from({ length: series ? 4 : 7 }, (_, index) => (
    <div key={index} aria-hidden="true">
      <Skeleton className={cn(series ? seriesPortraitFrame : publicationPortraitFrame, "motion-reduce:animate-none")} />
      <Skeleton className="mx-auto mt-2 h-4 w-2/3 rounded-sm motion-reduce:animate-none" />
      <Skeleton className={cn("mx-auto mt-1.5 h-2.5 rounded-sm motion-reduce:animate-none", series ? "w-1/2" : "w-1/4")} />
    </div>
  ));
}
