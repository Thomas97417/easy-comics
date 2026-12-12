import { convexQuery } from "@convex-dev/react-query";
import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { usePaginatedQuery } from "convex/react";
import { ArrowLeft, BookOpen } from "lucide-react";
import { comicGrid, PublicationCard } from "@/components/comics/comic-cards";
import { ComicLoading, ComicLoadMore, ComicMissing, comicWidth } from "@/components/comics/comic-layout";
import { FollowCreator, SeriesLike } from "@/components/comics/community-actions";
import { buttonVariants } from "@/components/ui/button";
import { comicChapters } from "@/lib/comic/format";
import { cn } from "@/lib/utils";

const seriesQuery = (seriesId: string) => convexQuery(api.comicSeries.get, { seriesId });

export const Route = createFileRoute("/series/$seriesId")({
  loader: async ({ context, params }) => {
    const series = await context.queryClient.ensureQueryData(seriesQuery(params.seriesId));
    return series?.title ?? "Série";
  },
  head: ({ loaderData }) => ({ meta: [{ title: `${loaderData} — Easy Comics` }] }),
  component: SeriesPage,
});

function SeriesPage() {
  const { seriesId } = Route.useParams();
  const { data: series } = useSuspenseQuery(seriesQuery(seriesId));
  const { results: chapters, status, loadMore } = usePaginatedQuery(
    api.comicSeries.chapters, series ? { seriesId: series._id } : "skip", { initialNumItems: 12 },
  );
  if (!series) return <ComicMissing title="Série introuvable" />;

  const { creator, genre } = series;
  const firstChapter = chapters[0];
  return (
    <main>
      <header className="comic-intro">
        <div className={cn(comicWidth, "flex items-center gap-8 py-8 sm:py-10 lg:gap-12")}>
          {series.cover && (
            <img src={series.cover} alt="" className="hidden aspect-[3/4] w-40 shrink-0 -rotate-3 rounded-sm border-[3px] border-(--site-ink) object-cover object-top shadow-[5px_5px_var(--site-shadow)] sm:block lg:w-48" />
          )}
          <div className="min-w-0 space-y-3">
            <h1 className="comic-type text-5xl wrap-break-word sm:text-7xl">{series.title}</h1>
            <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm text-muted-foreground">
              {creator && <>Par <Link to="/createurs/$creatorId" params={{ creatorId: creator._id }} className="font-bold text-foreground hover:underline">{creator.name}</Link> <span aria-hidden="true">·</span></>}
              {genre && <>{genre} <span aria-hidden="true">·</span></>}
              {comicChapters(series.chapterCount)}
            </p>
            {series.description && <p className="max-w-2xl text-sm leading-6 wrap-break-word whitespace-pre-wrap sm:text-base">{series.description}</p>}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              {firstChapter && (
                <Link
                  to="/publications/$publicationId" params={{ publicationId: firstChapter._id }}
                  className={cn(buttonVariants(), "ink-button h-11 gap-2 bg-(--site-red) px-4 text-sm text-white [a]:hover:bg-[#c21f1d]")}
                >
                  <BookOpen aria-hidden="true" /> Lire le premier chapitre
                </Link>
              )}
              <SeriesLike seriesId={series._id} liked={!!series.viewer?.liked} count={series.likeCount} />
              {creator && <FollowCreator creatorId={creator._id} viewer={series.viewer} />}
            </div>
          </div>
        </div>
      </header>
      <section aria-labelledby="series-chapters" className={cn(comicWidth, "space-y-5 py-7 sm:py-9")}>
        <div className="flex items-center justify-between gap-2">
          <h2 id="series-chapters" className="comic-type text-3xl sm:text-4xl">Chapitres</h2>
          <Link to="/decouvrir" search={{ vue: "series" }} className="inline-flex min-h-11 items-center gap-2 text-sm font-bold hover:text-primary">
            <ArrowLeft className="size-4" aria-hidden="true" /> Toutes les séries
          </Link>
        </div>
        {status === "LoadingFirstPage" && <ComicLoading label="Chargement des chapitres…" />}
        <div className={comicGrid}>
          {chapters.map((chapter) => <PublicationCard key={chapter._id} publication={chapter} />)}
        </div>
        <ComicLoadMore status={status} onMore={() => loadMore(12)} />
      </section>
    </main>
  );
}
