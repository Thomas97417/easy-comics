import { hasSeriesCriteria, type SeriesCriteria } from "@my-better-t-app/backend/series-tags";
import { useNavigate } from "@tanstack/react-router";
import { useRef } from "react";
import { useRouteList } from "@/hooks/use-route-list";
import type { CreatorPeriod } from "@/lib/comic/creator-ranking";
import { recentChapters } from "@/lib/comic/route-lists";
import { criteriaSearch } from "@/lib/comic/series-criteria";
import { formatArgs, type FormatFilter, type SeriesSort, type TagFilter } from "@/lib/comic/series-sort";
import { cn } from "@/lib/utils";
import { CreatorRanking } from "../creators/creator-ranking";
import { useCreatorRanking } from "../creators/use-creator-ranking";
import { LayoutToggle, type CollectionLayout } from "../layout-toggle";
import { ReadingFormatMenu } from "../reading-format-menu";
import { SeriesTagSourceContext } from "../series/use-series-tag-counts";
import { DiscoverFeatureEmpty } from "./discover-feature";
import { DiscoverFeatureCarousel } from "./discover-feature-carousel";
import { discoverColumns, DiscoverResults } from "./discover-results";
import { DiscoverTabs } from "./discover-tabs";
import { ActiveSeriesCriteria, SeriesCriteriaMenu } from "./series-criteria-menu";
import { SeriesSortMenu } from "./series-sort-menu";
import { ActiveSeriesTags, SeriesTagFilter, SeriesTagPanel } from "./series-tag-filter";
import { useCatalogHighlights } from "./use-catalog-highlights";
import { useSeriesCatalog } from "./use-series-catalog";

export function DiscoverCatalog({ creatorPeriod, format, series, sort = "recentes", tags, criteria = {}, layout, onLayoutChange }: {
  creatorPeriod?: CreatorPeriod;
  criteria?: SeriesCriteria;
  format?: FormatFilter;
  series: boolean;
  sort?: SeriesSort;
  tags: TagFilter[];
  layout: CollectionLayout;
  onLayoutChange: (layout: CollectionLayout) => void;
}) {
  const chapters = useRouteList(recentChapters, series || creatorPeriod ? "skip" : formatArgs(format));
  const chapterHighlights = useCatalogHighlights(series || creatorPeriod ? null : chapters, format);
  const catalog = useSeriesCatalog(series, sort, tags, format, criteria);
  const ranking = useCreatorRanking(creatorPeriod);
  const navigate = useNavigate({ from: "/decouvrir" });
  const listing = useRef<HTMLDivElement>(null);
  const filtered = series && tags.length > 0;
  const seriesGrid = series && layout === "grid";
  function filterByCriteria(next: SeriesCriteria) {
    void navigate({
      search: ({ statut, minChapitres, maxChapitres, minPages, maxPages, ...previous }) => ({
        ...previous, ...criteriaSearch(next),
        ...(previous.format === "webtoon" && (next.minPages || next.maxPages) ? { format: undefined } : {}),
      }),
      resetScroll: false,
    });
  }
  async function filterByTags(next: TagFilter[]) {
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
  const highlights = series ? catalog : chapterHighlights;
  const { featured, loadingFeatured } = creatorPeriod ? ranking : highlights;
  const refreshing = !creatorPeriod && highlights.refreshingFeatured;
  const hasFeature = loadingFeatured || featured.length > 0;
  const carousel = hasFeature && (
    <DiscoverFeatureCarousel items={featured} refreshing={refreshing} kind={creatorPeriod ? "creator" : series ? "series" : "chapter"} />
  );
  if (creatorPeriod) return (
    <>
      {carousel}
      <CreatorRanking period={creatorPeriod} ranking={ranking} hasFeature={hasFeature} />
    </>
  );
  return (
    <SeriesTagSourceContext value={catalog.tagSource}>
      {carousel}
      <section
        id={series ? "series" : undefined} aria-label={series ? "Séries à suivre" : "Derniers chapitres"}
        aria-busy={loading} className={cn("scroll-mt-4", hasFeature && "mt-5 sm:mt-9")}
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 sm:mb-5">
          <DiscoverTabs />
          <div className="@container flex min-w-0 items-center justify-end gap-2 max-md:w-full max-[380px]:gap-1 md:flex-1 [&>button]:transition-colors">
            <ReadingFormatMenu
              format={format} compact={series}
              onChange={(format) => void navigate({
                search: (previous) => ({ ...previous, format, ...(format === "webtoon" && { minPages: undefined, maxPages: undefined }) }),
                resetScroll: false,
              })}
            />
            {series && <SeriesCriteriaMenu value={criteria} onChange={filterByCriteria} />}
            {series && <SeriesTagFilter tags={tags} format={format} onChange={filterByTags} />}
            {series && <SeriesSortMenu sort={sort} />}
            <div className="rounded-lg border bg-card p-1">
              <LayoutToggle label={series ? "Affichage des séries" : "Affichage des chapitres"} value={layout} onChange={onLayoutChange} />
            </div>
          </div>
        </div>
        {series && <ActiveSeriesCriteria value={criteria} onChange={filterByCriteria} />}
        {filtered && <ActiveSeriesTags tags={tags} onChange={filterByTags} />}
        <div ref={listing} className={cn(
          series && "scroll-mt-5 lg:grid lg:items-start",
          series && (seriesGrid ? discoverColumns : "lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-6 xl:gap-8"),
        )}>
          {/* Les filtres occupent deux colonnes pour garder la largeur des cartes de chapitres. */}
          {series && <SeriesTagPanel tags={tags} format={format} onChange={filterByTags} className={seriesGrid ? "-col-start-3 -col-end-1" : "col-start-2"} />}
          <div className={cn("min-w-0", seriesGrid && "lg:col-start-1 lg:-col-end-3")}>
            <DiscoverResults
              key={series ? "series" : "chapters"}
              queryKey={JSON.stringify([format, sort, tags, criteria])}
              emptyState={results.length || loadingFeatured || refreshing ? null : (
                <CatalogEmpty filtered={filtered} series={series} format={format} restricted={series && hasSeriesCriteria(criteria)} />
              )}
              series={series} layout={layout} results={results} status={status} loadMore={loadMore}
            />
          </div>
        </div>
      </section>
    </SeriesTagSourceContext>
  );
}

function CatalogEmpty({ filtered, series, format, restricted }: { filtered: boolean; series: boolean; format?: FormatFilter; restricted: boolean }) {
  if (!restricted && !filtered && !format) return <DiscoverFeatureEmpty series={series} />;
  return (
    <p role="status" className="rounded-xl border bg-muted/40 px-4 py-10 text-center text-sm text-muted-foreground">
      {restricted ? "Aucune série ne correspond à ces filtres. Essayez de modifier le statut, le nombre de chapitres ou de pages."
        : filtered ? "Aucune série ne correspond à votre sélection. Essayez de retirer un tag."
        : format === "webtoon" ? "La communauté n’a pas encore publié de webtoon." : "Aucune œuvre en planches pour le moment."}
    </p>
  );
}
