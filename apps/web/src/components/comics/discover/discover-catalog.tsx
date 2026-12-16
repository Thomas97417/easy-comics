import { ReadingFormatFilter } from "../format-filter";
import type { SeriesTag } from "@my-better-t-app/backend/series-tags";
import { useNavigate } from "@tanstack/react-router";
import { Skeleton } from "@/components/ui/skeleton";
import { useRouteList } from "@/hooks/use-route-list";
import { recentChapters } from "@/lib/comic/route-lists";
import { formatArgs, type FormatFilter, type SeriesSort } from "@/lib/comic/series-sort";
import { cn } from "@/lib/utils";
import { RecentChapterCard } from "../comic-cards";
import { ComicLoadMore } from "../comic-layout";
import { comicList } from "../comic-list-row";
import { LayoutToggle, type CollectionLayout } from "../layout-toggle";
import { publicationPortraitFrame, seriesPortraitFrame } from "../publication-portrait";
import { DiscoverFeatureLoading } from "./discover-feature";
import { DiscoverFeatureCarousel } from "./discover-feature-carousel";
import { DiscoverSeriesCard } from "./discover-series-card";
import { SeriesSortMenu } from "./series-sort-menu";
import { ActiveSeriesTags, SeriesTagFilter } from "./series-tag-filter";
import { useSeriesCatalog } from "./use-series-catalog";

const chapterGrid = "grid grid-cols-2 items-start gap-x-4 gap-y-6 sm:grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] sm:gap-x-5 sm:gap-y-8";
const seriesGrid = "grid grid-cols-2 items-start gap-x-3 gap-y-7 sm:gap-x-5 sm:gap-y-9 md:grid-cols-3 lg:grid-cols-4";

export function DiscoverCatalog({ format, series, sort = "recentes", tags, layout, onLayoutChange }: {
  format?: FormatFilter;
  series: boolean;
  sort?: SeriesSort;
  tags: SeriesTag[];
  layout: CollectionLayout;
  onLayoutChange: (layout: CollectionLayout) => void;
}) {
  const chapters = useRouteList(recentChapters, series ? "skip" : formatArgs(format));
  const catalog = useSeriesCatalog(series, sort, tags, format);
  const navigate = useNavigate({ from: "/decouvrir" });
  const filtered = series && tags.length > 0;
  function filterByTags(next: SeriesTag[]) {
    void navigate({
      search: (previous) => ({ ...previous, tags: next.join(",") || undefined }),
      resetScroll: false,
    });
  }
  const { results, status, loadMore } = series ? catalog : chapters;
  const loading = status === "LoadingFirstPage";
  const loadingFeatured = series ? catalog.loadingFeatured : loading;
  const featured = series ? catalog.featured : chapters.results.slice(0, 3);
  const grid = layout === "grid";
  const listing = grid ? (series ? seriesGrid : chapterGrid) : comicList;

  return (
    <>
      <div className="mb-5">
        <ReadingFormatFilter format={format} onChange={(value) => void navigate({
          search: (previous) => ({ ...previous, format: value }), resetScroll: false,
        })} />
      </div>
      {format && !loadingFeatured && !featured.length ? (
        <p role="status" className="rounded-xl border bg-muted/40 py-10 text-center text-sm text-muted-foreground">
          {format === "webtoon" ? "La communauté n’a pas encore publié de webtoon." : "Aucune œuvre en planches pour le moment."}
        </p>
      ) : loadingFeatured ? <DiscoverFeatureLoading series={series} /> : (
        <DiscoverFeatureCarousel key={series ? "series" : "chapters"} items={featured} series={series} />
      )}
      {(filtered || results.length > 0 || status !== "Exhausted") && (
        <section aria-labelledby="discover-list-title" aria-busy={loading} className="mt-8 sm:mt-11">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 sm:mb-5">
            <h2 id="discover-list-title" className="comic-type section-title text-[clamp(1.5rem,3.8vw,2.65rem)]">
              {series ? "Séries à suivre" : format === "webtoon" ? "Derniers épisodes" : "Derniers chapitres"}
            </h2>
            {!loadingFeatured && (
              <div className={cn("ml-auto flex items-center gap-2", series && "max-sm:w-full")}>
                {series && <SeriesTagFilter tags={tags} onChange={filterByTags} />}
                {series && <SeriesSortMenu sort={sort} />}
                <div className="rounded-lg border bg-card p-1">
                  <LayoutToggle label={series ? "Affichage des séries" : format === "webtoon" ? "Affichage des épisodes" : "Affichage des chapitres"} value={layout} onChange={onLayoutChange} />
                </div>
              </div>
            )}
          </div>
          {filtered && <ActiveSeriesTags tags={tags} onChange={filterByTags} />}
          {filtered && status === "Exhausted" && !results.length && (
            <p role="status" className="rounded-lg border bg-muted/40 px-4 py-10 text-center text-sm text-muted-foreground">
              Aucune série ne correspond à votre sélection. Essayez de retirer un tag.
            </p>
          )}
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
      <Skeleton key={index} aria-hidden="true" className="h-52 rounded-xl motion-reduce:animate-none lg:h-48" />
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
