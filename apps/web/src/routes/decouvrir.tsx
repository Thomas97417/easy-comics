import { hasSeriesCriteria } from "@my-better-t-app/backend/series-tags";
import { createFileRoute } from "@tanstack/react-router";
import type { PaginationResult } from "convex/server";
import { ComicCollectionPage } from "@/components/comics/comic-layout";
import { DiscoverCatalog } from "@/components/comics/discover/discover-catalog";
import { DiscoverVisitContext, useDiscoverVisit } from "@/components/comics/discover/use-discover-visit";
import { RouteListCacheContext } from "@/hooks/use-route-list";
import type { DiscoverSearch } from "@/lib/comic/discover-history";
import { criteriaSearch, parseSeriesCriteria } from "@/lib/comic/series-criteria";
import { creatorRanking, featuredSeries, recentChapters, recentSeries, seriesTagCombinations } from "@/lib/comic/route-lists";
import { formatArgs, isSeriesSort, parseSeriesTags, seriesCatalogArgs } from "@/lib/comic/series-sort";
import { discoverMetadata } from "@/lib/seo/discover";
import { publicHead } from "@/lib/seo/head";

export const Route = createFileRoute("/decouvrir")({
  validateSearch: (search: Record<string, unknown>): DiscoverSearch => {
    if (search.vue === "createurs") return search.periode === "global"
      ? { vue: "createurs", periode: "global" } : { vue: "createurs" };
    const format = search.format === "webtoon" || search.format === "planches" ? search.format : undefined;
    if (search.vue !== "series") return format ? { format } : {};
    const tags = parseSeriesTags(search.tags);
    const criteria = parseSeriesCriteria(search);
    return {
      vue: "series", ...(format && { format }),
      ...criteriaSearch(criteria),
      ...(format === "webtoon" && (criteria.minPages || criteria.maxPages) ? { format: undefined } : {}),
      ...(isSeriesSort(search.tri) && search.tri !== "recentes" && { tri: search.tri }),
      ...(tags.length > 0 && { tags: tags.join(",") }),
    };
  },
  loaderDeps: ({ search }) => ({
    vue: search.vue, periode: search.periode, tri: search.tri, format: search.format,
    tags: parseSeriesTags(search.tags), criteria: parseSeriesCriteria(search),
  }),
  loader: async ({ context, deps, preload }) => {
    if (context.unmatchedPath) return;
    if (deps.vue === "createurs") {
      await Promise.all([
        creatorRanking.loadPublic(context, { period: "week" }, preload),
        deps.periode === "global" && creatorRanking.loadPublic(context, { period: "all" }, preload),
      ]);
      return;
    }
    if (deps.vue !== "series") return recentChapters.loadPublic(context, formatArgs(deps.format), preload);
    const { catalog, featured } = seriesCatalogArgs(deps.tri, deps.tags, deps.format, deps.criteria);
    const filtered = deps.tags.length > 0 || !!deps.format || hasSeriesCriteria(deps.criteria);
    await Promise.all([
      recentSeries.loadPublic(context, catalog, preload),
      import.meta.env.SSR && filtered && seriesTagCombinations.loadPublic(context, {}, preload),
      featured && featuredSeries.loadPublic(context, featured, preload),
    ]);
    // Au survol, ne pas précharger les compteurs. En SSR, réutiliser les cartes comme dans le navigateur.
    if (import.meta.env.SSR && !filtered) {
      const page = context.queryClient.getQueryData<PaginationResult<unknown>>(recentSeries.firstPage(catalog).queryKey);
      if (!page?.isDone) await seriesTagCombinations.loadPublic(context, {}, preload);
    }
  },
  head: ({ match }) => {
    const page = discoverMetadata(match.search);
    return publicHead(match, {
      ...page, schema: { "@type": "CollectionPage", name: page.title, inLanguage: "fr" },
    });
  },
  component: DiscoverPage,
});

function DiscoverPage() {
  const { vue, periode, tri, tags, format, criteria } = Route.useLoaderDeps();
  const { visit, layout, setLayout } = useDiscoverVisit(Route.useSearch({ structuralSharing: true }));
  return (
    <ComicCollectionPage className="pt-4 pb-14 sm:pt-7 sm:pb-20">
      <h1 className="sr-only">Découvrir</h1>
      <DiscoverVisitContext value={visit}>
        <RouteListCacheContext value={visit.lists}>
          <DiscoverCatalog
            creatorPeriod={vue === "createurs" ? (periode === "global" ? "all" : "week") : undefined}
            format={format} series={vue === "series"} sort={tri} tags={tags} criteria={criteria} layout={layout} onLayoutChange={setLayout}
          />
        </RouteListCacheContext>
      </DiscoverVisitContext>
    </ComicCollectionPage>
  );
}
