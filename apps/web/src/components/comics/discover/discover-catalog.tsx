import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { usePaginatedQuery } from "convex/react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { PublicationCard, SeriesCard, seriesGrid } from "../comic-cards";
import { ComicLoadMore } from "../comic-layout";
import { LayoutToggle, type CollectionLayout } from "../layout-toggle";
import { publicationPortraitFrame } from "../publication-portrait";
import { DiscoverFeature, DiscoverFeatureLoading } from "./discover-feature";

const pageSize = 12;
const initialPage = { initialNumItems: pageSize + 1 };
const publicationGrid = "grid grid-cols-2 items-start gap-x-4 gap-y-6 sm:grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] sm:gap-x-5 sm:gap-y-8";

export function DiscoverCatalog({ series, layout, onLayoutChange }: {
  series: boolean;
  layout: CollectionLayout;
  onLayoutChange: (layout: CollectionLayout) => void;
}) {
  const publications = usePaginatedQuery(api.comicPublications.list, series ? "skip" : {}, initialPage);
  const seriesCatalog = usePaginatedQuery(api.comicSeries.list, series ? {} : "skip", initialPage);
  const { results, status, loadMore } = series ? seriesCatalog : publications;
  const [featured, ...entries] = results;
  const loading = status === "LoadingFirstPage";
  const portrait = !series && layout === "grid";
  const listing = layout === "list" ? "grid gap-3" : series
    ? cn(seriesGrid, "items-stretch gap-3 sm:gap-x-5 sm:gap-y-6 lg:grid-cols-4")
    : publicationGrid;

  return (
    <>
      {loading ? <DiscoverFeatureLoading series={series} /> : <DiscoverFeature item={featured} series={series} />}
      {(entries.length > 0 || status !== "Exhausted") && (
        <section aria-labelledby="discover-list-title" aria-busy={loading} className="mt-8 sm:mt-11">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 sm:mb-5">
            <h2 id="discover-list-title" className="comic-type section-title text-[clamp(1.5rem,3.8vw,2.65rem)]">
              {series ? "Séries à suivre" : "Dernières publications"}
            </h2>
            {!loading && (
              <div className="ml-auto rounded-lg border bg-card p-1">
                <LayoutToggle label={series ? "Affichage des séries" : "Affichage des publications"} value={layout} onChange={onLayoutChange} />
              </div>
            )}
          </div>
          <div className={listing}>
            {loading ? Array.from({ length: portrait ? 7 : 4 }, (_, index) => (
              <div key={index} aria-hidden="true" className={cn(!portrait && "overflow-hidden rounded-xl border bg-card")}>
                <Skeleton className={cn("motion-reduce:animate-none", portrait ? publicationPortraitFrame : layout === "list" ? "h-28" : "aspect-[3/4]")} />
                {layout === "grid" && <Skeleton className={cn("h-4 w-2/3 rounded-sm motion-reduce:animate-none", portrait ? "mx-auto mt-2" : "m-4")} />}
                {portrait && <Skeleton className="mx-auto mt-1.5 h-2.5 w-1/4 rounded-sm motion-reduce:animate-none" />}
              </div>
            )) : entries.map((item) => (
              "chapterCount" in item
                ? <SeriesCard key={item._id} series={item} layout={layout} variant="discover" />
                : <PublicationCard key={item._id} publication={item} layout={layout} variant="discover" />
            ))}
          </div>
          <ComicLoadMore status={status} onMore={() => loadMore(pageSize)} />
        </section>
      )}
    </>
  );
}
