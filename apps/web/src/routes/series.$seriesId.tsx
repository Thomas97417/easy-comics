import { convexQuery } from "@convex-dev/react-query";
import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { ArrowLeft, BookOpen } from "lucide-react";
import { comicGrid, PublicationCard } from "@/components/comics/comic-cards";
import { ComicLoading, ComicLoadMore, ComicMissing, comicHeadline, comicWidth } from "@/components/comics/comic-layout";
import { FollowCreator, SeriesLike } from "@/components/comics/community-actions";
import { buttonVariants } from "@/components/ui/button";
import { useRouteList } from "@/hooks/use-route-list";
import { prefetchLifetime, seriesChapters } from "@/lib/comic/route-lists";
import { comicChapters, formatComicViews } from "@/lib/comic/format";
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
  const { results: chapters, status, loadMore } = useRouteList(seriesChapters, series ? { seriesId: series._id } : "skip");
  if (!series) return <ComicMissing title="Série introuvable" />;

  const { creator, genre } = series;
  const firstChapter = chapters[0];
  return (
    <main>
      <header className="print-panel border-b bg-muted/50">
        <div className={cn(comicWidth, "flex flex-col items-center gap-6 py-8 sm:flex-row sm:gap-9 sm:py-12 lg:gap-14")}>
          {series.cover && (
            <img src={series.cover} alt={`Couverture de la série « ${series.title} »`} fetchPriority="high" className="aspect-[3/4] w-36 shrink-0 rounded-md object-cover object-top shadow-lg sm:w-48 lg:w-60" />
          )}
          <div className="w-full min-w-0 space-y-4">
            <h1 className={cn(comicHeadline, "text-[clamp(2.5rem,6vw,5rem)] wrap-anywhere")}>{series.title}</h1>
            <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm wrap-anywhere text-muted-foreground">
              {creator && <>Par <Link to="/createurs/$creatorId" params={{ creatorId: creator._id }} className="font-bold text-foreground hover:underline">{creator.name}</Link> <span aria-hidden="true">·</span></>}
              {genre && <>{genre} <span aria-hidden="true">·</span></>}
              <span>{comicChapters(series.chapterCount)}</span>
              <span aria-hidden="true">·</span>
              <span>{formatComicViews(series.viewCount)}</span>
            </p>
            {series.description && <p className="max-w-2xl text-sm leading-6 wrap-break-word whitespace-pre-wrap sm:text-base">{series.description}</p>}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              {firstChapter && (
                <Link
                  to="/publications/$publicationId" params={{ publicationId: firstChapter._id }}
                  className={cn(buttonVariants({ variant: "brand" }), "mb-[3px] h-11 gap-2 rounded-md px-4 text-sm font-semibold")}
                >
                  <BookOpen aria-hidden="true" /> {series.chapterCount === 1 ? "Lire le chapitre" : "Lire le premier chapitre"}
                </Link>
              )}
              <SeriesLike seriesId={series._id} liked={!!series.viewer?.liked} count={series.likeCount} className="h-[calc(2.75rem_+_3px)]" />
              {creator && <FollowCreator creatorId={creator._id} viewer={series.viewer} />}
            </div>
          </div>
        </div>
      </header>
      <section aria-labelledby="series-chapters" className={cn(comicWidth, "space-y-6 py-8 sm:py-12")}>
        <div className="flex items-center justify-between gap-2">
          <h2 id="series-chapters" className="comic-type section-title text-2xl sm:text-4xl">Chapitres</h2>
          <Link to="/decouvrir" search={{ vue: "series" }} className="inline-flex min-h-11 items-center gap-2 text-xs font-semibold hover:text-primary sm:text-sm">
            <ArrowLeft className="size-4" aria-hidden="true" /> Toutes les séries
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
