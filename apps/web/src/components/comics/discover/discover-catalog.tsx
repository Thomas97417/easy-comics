import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { usePaginatedQuery } from "convex/react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { comicGrid, PublicationCard, SeriesCard, seriesGrid } from "../comic-cards";
import { ComicLoadMore } from "../comic-layout";
import { LayoutToggle, type CollectionLayout } from "../layout-toggle";
import { DiscoverFeature, DiscoverFeatureLoading } from "./discover-feature";

const pageSize = 12;
const initialPage = { initialNumItems: pageSize + 1 };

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
  const listing = layout === "list" ? "grid gap-3" : cn(
    series ? cn(seriesGrid, "lg:grid-cols-4") : comicGrid,
    "items-stretch gap-3 sm:gap-x-5 sm:gap-y-6",
  );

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
            {loading ? Array.from({ length: 4 }, (_, index) => (
              <div key={index} aria-hidden="true" className="overflow-hidden rounded-xl border bg-card">
                <Skeleton className={cn("motion-reduce:animate-none", layout === "list" ? "h-28" : series ? "aspect-[3/4]" : "aspect-[16/10]")} />
                {layout === "grid" && <Skeleton className="m-4 h-4 w-2/3 rounded-sm motion-reduce:animate-none" />}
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
