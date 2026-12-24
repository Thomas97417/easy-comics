import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowLeft, SlidersHorizontal } from "lucide-react";
import { type SeriesCardData } from "@/components/comics/comic-cards";
import { ComicLoadMore, ComicMissing, ComicPageIntro, comicWidth } from "@/components/comics/comic-layout";
import { DiscoverSeriesCard } from "@/components/comics/discover/discover-series-card";
import { buttonVariants } from "@/components/ui/button";
import { useRouteList } from "@/hooks/use-route-list";
import { recentSeries } from "@/lib/comic/route-lists";
import { tagFromSlug, tagPath } from "@/lib/comic/tag-directory";
import { seriesPath } from "@/lib/seo/catalog";
import { publicHead } from "@/lib/seo/head";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/tags/$slug")({
  loader: async ({ context, params }) => {
    const tag = tagFromSlug(params.slug);
    if (!tag || context.unmatchedPath) throw notFound();
    const [result, { tagDescriptions }] = await Promise.all([
      context.queryClient.fetchQuery({
        ...recentSeries.firstPage({ tags: [tag] }), staleTime: 30_000,
      }),
      import("@/lib/seo/tag-descriptions"),
    ]);
    const cards = result.page as SeriesCardData[];
    if (!cards.length) throw notFound();
    return {
      tag, description: tagDescriptions[tag],
      urls: cards.map(card => new URL(seriesPath(card._id), context.siteOrigin).href),
    };
  },
  head: ({ match, loaderData }) => {
    if (!loaderData) return { meta: [{ title: "Tag introuvable — Trame" }] };
    const { tag, description, urls } = loaderData;
    return publicHead(match, {
      path: tagPath(tag), title: `${tag} — BD, mangas et webtoons à lire en ligne sur Trame`,
      description,
      schema: { "@type": "CollectionPage", name: tag, mainEntity: {
        "@type": "ItemList", itemListElement: urls.map((url, i) => ({ "@type": "ListItem", position: i + 1, url })),
      } },
    });
  },
  notFoundComponent: () => <ComicMissing title="Tag introuvable" />,
  component: TagSeries,
});

function TagSeries() {
  const { tag, description } = Route.useLoaderData();
  const { results, loadMore, status } = useRouteList(recentSeries, { tags: [tag] });
  return (
    <main>
      <ComicPageIntro title={tag} actions={
        <Link to="/decouvrir" search={{ vue: "series", tags: tag }} hash="series"
          className={cn(buttonVariants(), "h-11 rounded-lg px-4 font-semibold")}>
          <SlidersHorizontal /> Affiner la recherche
        </Link>
      }>
        <p className="max-w-2xl text-pretty leading-relaxed text-muted-foreground">{description}</p>
        <Link to="/tags" preload={false} className="inline-flex items-center gap-2 text-sm font-semibold hover:text-primary">
          <ArrowLeft className="size-4" /> Toutes les collections
        </Link>
      </ComicPageIntro>
      <section className={cn(comicWidth, "py-8 sm:py-12")}>
        <h2 className="comic-type section-title mb-6 text-3xl">Dernières séries mises à jour</h2>
        <div className="grid grid-cols-2 items-start gap-x-4 gap-y-7 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {results.map(series => <DiscoverSeriesCard key={series._id} series={series} layout="grid" />)}
        </div>
        {status === "Exhausted" && !results.length && <p>Aucune série publique avec ce tag.</p>}
        <ComicLoadMore status={status} onMore={loadMore} />
      </section>
    </main>
  );
}
