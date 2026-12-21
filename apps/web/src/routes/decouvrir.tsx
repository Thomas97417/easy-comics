import { createFileRoute } from "@tanstack/react-router";
import { ComicCollectionPage } from "@/components/comics/comic-layout";
import { DiscoverCatalog } from "@/components/comics/discover/discover-catalog";
import { DiscoverVisitContext, useDiscoverVisit } from "@/components/comics/discover/use-discover-visit";
import { RouteListCacheContext } from "@/hooks/use-route-list";
import type { DiscoverSearch } from "@/lib/comic/discover-history";
import { creatorRanking, featuredSeries, recentChapters, recentSeries } from "@/lib/comic/route-lists";
import { formatArgs, isSeriesSort, parseSeriesTags, seriesListArgs } from "@/lib/comic/series-sort";
import { discoverMetadata } from "@/lib/seo/discover";
import { publicHead } from "@/lib/seo/head";

export const Route = createFileRoute("/decouvrir")({
  validateSearch: (search: Record<string, unknown>): DiscoverSearch => {
    if (search.vue === "createurs") return search.periode === "global"
      ? { vue: "createurs", periode: "global" } : { vue: "createurs" };
    const format = search.format === "webtoon" || search.format === "planches" ? search.format : undefined;
    if (search.vue !== "series") return format ? { format } : {};
    const tags = parseSeriesTags(search.tags);
    return {
      vue: "series", ...(format && { format }),
      ...(isSeriesSort(search.tri) && search.tri !== "recentes" && { tri: search.tri }),
      ...(tags.length > 0 && { tags: tags.join(",") }),
    };
  },
  loaderDeps: ({ search: { vue, periode, tri, tags, format } }) => ({ vue, periode, tri, format, tags: parseSeriesTags(tags) }),
  loader: async ({ context, deps, preload }) => {
    if (context.unmatchedPath) return;
    if (deps.vue === "createurs") {
      await Promise.all([
        creatorRanking.loadPublic(context, { period: "week" }, preload),
        deps.periode === "global" && creatorRanking.loadPublic(context, { period: "all" }, preload),
      ]);
      return;
    }
    const filter = formatArgs(deps.format);
    if (deps.vue !== "series") return recentChapters.loadPublic(context, filter, preload);
    const args = { ...seriesListArgs(deps.tri, deps.tags), ...filter };
    if (!args.sort && !args.tags) return recentSeries.loadPublic(context, args, preload);
    await Promise.all([
      recentSeries.loadPublic(context, args, preload),
      featuredSeries.loadPublic(context, filter, preload),
    ]);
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
  const { vue, periode, tri, tags, format } = Route.useLoaderDeps();
  const { visit, layout, setLayout } = useDiscoverVisit(Route.useSearch({ structuralSharing: true }));
  return (
    <ComicCollectionPage className="pt-4 pb-14 sm:pt-7 sm:pb-20">
      <h1 className="sr-only">Découvrir</h1>
      <DiscoverVisitContext value={visit}>
        <RouteListCacheContext value={visit.lists}>
          <DiscoverCatalog
            creatorPeriod={vue === "createurs" ? (periode === "global" ? "all" : "week") : undefined}
            format={format} series={vue === "series"} sort={tri} tags={tags} layout={layout} onLayoutChange={setLayout}
          />
        </RouteListCacheContext>
      </DiscoverVisitContext>
    </ComicCollectionPage>
  );
}
