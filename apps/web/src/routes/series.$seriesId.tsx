import { convexQuery } from "@convex-dev/react-query";
import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { ArrowLeft } from "lucide-react";
import { comicGrid, PublicationCard } from "@/components/comics/comic-cards";
import { ComicLoading, ComicLoadMore, ComicMissing, comicWidth } from "@/components/comics/comic-layout";
import { useReadingReturn } from "@/components/comics/discover/use-discover-return";
import { SeriesHeader } from "@/components/comics/series/series-header";
import { useRouteList } from "@/hooks/use-route-list";
import { prefetchLifetime, seriesChapters } from "@/lib/comic/route-lists";
import { seriesMetadata } from "@/lib/seo/catalog";
import { publicHead } from "@/lib/seo/head";
import { cn } from "@/lib/utils";

const seriesQuery = (seriesId: string) => ({
  ...convexQuery(api.comicSeries.get, { seriesId }),
  gcTime: import.meta.env.SSR ? Infinity : prefetchLifetime,
});

export const Route = createFileRoute("/series/$seriesId")({
  pendingMs: 0,
  pendingMinMs: 0,
  pendingComponent: () => <ComicLoading label="Chargement de la série…" />,
  loader: async ({ context, params, preload }) => {
    if (context.unmatchedPath) return;
    const series = await context.queryClient.ensureQueryData(seriesQuery(params.seriesId));
    if (!series) throw notFound();
    await seriesChapters.loadPublic(context, { seriesId: series._id }, preload);
    return seriesMetadata(context.siteOrigin, series);
  },
  head: ({ match, loaderData }) => loaderData
    ? publicHead(match, loaderData)
    : { meta: [{ title: "Série introuvable — Trame" }] },
  notFoundComponent: () => <ComicMissing title="Série introuvable" />,
  component: SeriesPage,
});

function SeriesPage() {
  const { seriesId } = Route.useParams();
  const { data: series } = useSuspenseQuery(seriesQuery(seriesId));
  const back = useReadingReturn({ vue: "series", format: series?.webtoon ? "webtoon" : undefined });
  const { results: chapters, status, loadMore } = useRouteList(seriesChapters, series ? { seriesId: series._id } : "skip");
  if (!series) return <ComicMissing title="Série introuvable" />;

  return (
    <main>
      <SeriesHeader series={series} chapters={chapters} hasMore={status !== "Exhausted"} />
      <section aria-labelledby="series-chapters" className={cn(comicWidth, "space-y-6 py-8 sm:py-12")}>
        <div className="flex items-center justify-between gap-2">
          <h2 id="series-chapters" className="comic-type section-title text-2xl sm:text-4xl">Chapitres</h2>
          <Link {...back} className="inline-flex min-h-11 items-center gap-2 text-xs font-semibold hover:text-primary sm:text-sm">
            <ArrowLeft className="size-4" aria-hidden="true" /> {back.to === "/bibliotheque" ? "Ma bibliothèque" : "Toutes les séries"}
          </Link>
        </div>
        {status === "LoadingFirstPage" && <ComicLoading label="Chargement des chapitres…" />}
        <div className={comicGrid}>
          {chapters.map((chapter) => <PublicationCard key={chapter._id} publication={chapter} />)}
        </div>
        <ComicLoadMore status={status} onMore={loadMore} />
      </section>
    </main>
  );
}
