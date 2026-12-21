import type { SeriesTag } from "@my-better-t-app/backend/series-tags";
import { useNavigate } from "@tanstack/react-router";
import { useRef } from "react";
import { useRouteList } from "@/hooks/use-route-list";
import type { CreatorPeriod } from "@/lib/comic/creator-ranking";
import { recentChapters } from "@/lib/comic/route-lists";
import { formatArgs, type FormatFilter, type SeriesSort } from "@/lib/comic/series-sort";
import { cn } from "@/lib/utils";
import { CreatorRanking } from "../creators/creator-ranking";
import { useCreatorRanking } from "../creators/use-creator-ranking";
import { LayoutToggle, type CollectionLayout } from "../layout-toggle";
import { ReadingFormatMenu } from "../reading-format-menu";
import { DiscoverFeatureEmpty } from "./discover-feature";
import { DiscoverFeatureCarousel } from "./discover-feature-carousel";
import { DiscoverResults } from "./discover-results";
import { DiscoverTabs } from "./discover-tabs";
import { SeriesSortMenu } from "./series-sort-menu";
import { ActiveSeriesTags, SeriesTagFilter, SeriesTagPanel } from "./series-tag-filter";
import { useSeriesCatalog } from "./use-series-catalog";

export function DiscoverCatalog({ creatorPeriod, format, series, sort = "recentes", tags, layout, onLayoutChange }: {
  creatorPeriod?: CreatorPeriod;
  format?: FormatFilter;
  series: boolean;
  sort?: SeriesSort;
  tags: SeriesTag[];
  layout: CollectionLayout;
  onLayoutChange: (layout: CollectionLayout) => void;
}) {
  const chapters = useRouteList(recentChapters, series || creatorPeriod ? "skip" : formatArgs(format));
  const catalog = useSeriesCatalog(series, sort, tags, format);
  const ranking = useCreatorRanking(creatorPeriod);
  const navigate = useNavigate({ from: "/decouvrir" });
  const listing = useRef<HTMLDivElement>(null);
  const filtered = series && tags.length > 0;
  async function filterByTags(next: SeriesTag[]) {
    await navigate({
      search: (previous) => ({ ...previous, tags: next.join(",") || undefined }),
      resetScroll: false,
    });
    // Depuis le panneau fixe, montrer les premiers résultats sans remonter au carrousel.
    const element = listing.current;
    if (element && element.getBoundingClientRect().top < 0) element.scrollIntoView({ block: "start" });
  }
  const { results, status, loadMore } = series ? catalog : chapters;
  const loading = !results.length && status !== "Exhausted";
  const highlights = creatorPeriod ? ranking : series ? catalog : null;
  const loadingFeatured = highlights?.loadingFeatured ?? loading;
  const featured = highlights?.featured ?? chapters.results.slice(0, 3);
  const hasFeature = loadingFeatured || featured.length > 0;
  const carousel = hasFeature && (
    <DiscoverFeatureCarousel key={format} items={featured} kind={creatorPeriod ? "creator" : series ? "series" : "chapter"} />
  );
  if (creatorPeriod) return (
    <>
      {carousel}
      <CreatorRanking period={creatorPeriod} ranking={ranking} hasFeature={hasFeature} />
    </>
  );
  return (
    <>
      {carousel}
      <section aria-label={series ? "Séries à suivre" : "Derniers chapitres"} aria-busy={loading} className={cn(hasFeature && "mt-5 sm:mt-9")}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 sm:mb-5">
          <DiscoverTabs />
          <div className="@container flex min-w-0 items-center justify-end gap-2 max-md:w-full max-[360px]:gap-1 md:flex-1 [&>button]:transition-colors">
            <ReadingFormatMenu
              format={format} compact={series}
              onChange={(format) => void navigate({ search: (previous) => ({ ...previous, format }), resetScroll: false })}
            />
            {series && <SeriesTagFilter tags={tags} onChange={filterByTags} />}
            {series && <SeriesSortMenu sort={sort} />}
            <div className="rounded-lg border bg-card p-1">
              <LayoutToggle label={series ? "Affichage des séries" : "Affichage des chapitres"} value={layout} onChange={onLayoutChange} />
            </div>
          </div>
        </div>
        {filtered && <ActiveSeriesTags tags={tags} onChange={filterByTags} />}
        <div ref={listing} className={cn(series && "scroll-mt-5 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-6 xl:gap-8")}>
          {series && <SeriesTagPanel tags={tags} onChange={filterByTags} />}
          <div className="min-w-0">
            {!hasFeature && !format && <DiscoverFeatureEmpty series={series} />}
            {!hasFeature && format && (
              <p role="status" className="rounded-xl border bg-muted/40 py-10 text-center text-sm text-muted-foreground">
                {format === "webtoon" ? "La communauté n’a pas encore publié de webtoon." : "Aucune œuvre en planches pour le moment."}
              </p>
            )}
            {hasFeature && filtered && status === "Exhausted" && !results.length && (
              <p role="status" className="rounded-lg border bg-muted/40 px-4 py-10 text-center text-sm text-muted-foreground">
                Aucune série ne correspond à votre sélection. Essayez de retirer un tag.
              </p>
            )}
            <DiscoverResults
              key={JSON.stringify([series, format, sort, tags])}
              series={series} layout={layout} results={results} status={status} loadMore={loadMore}
            />
          </div>
        </div>
      </section>
    </>
  );
}
