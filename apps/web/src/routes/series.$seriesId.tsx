import { createFileRoute, Link } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { Id } from "@my-better-t-app/backend/convex/_generated/dataModel";
import { usePaginatedQuery, useQuery } from "convex/react";
import { ArrowLeft } from "lucide-react";
import { comicGrid, PublicationCard } from "@/components/comics/comic-cards";
import { ComicLoading, ComicLoadMore, ComicMissing, ComicPageIntro, comicWidth } from "@/components/comics/comic-layout";
import { FollowCreator, SeriesLike } from "@/components/comics/community-actions";
import { comicChapters } from "@/lib/comic/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/series/$seriesId")({
  head: () => ({ meta: [{ title: "Série — Easy Comics" }] }),
  component: SeriesPage,
});

function SeriesPage() {
  const { seriesId } = Route.useParams();
  const series = useQuery(api.comicSeries.get, { seriesId });
  if (series === undefined) return <main className={cn(comicWidth, "py-12")}><ComicLoading label="Chargement de la série…" /></main>;
  if (!series) return <ComicMissing title="Série introuvable" />;
  const { _id, creator, viewer } = series;
  return (
    <main>
      <ComicPageIntro title={series.title} actions={
        <div className="flex flex-wrap gap-2">
          <SeriesLike seriesId={_id} liked={!!viewer?.liked} count={series.likeCount} />
          {creator && <FollowCreator creatorId={creator._id} viewer={viewer} />}
        </div>
      }>
        <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm text-muted-foreground">
          {creator && <>Par <Link to="/createurs/$creatorId" params={{ creatorId: creator._id }} className="font-bold text-foreground hover:underline">{creator.name}</Link> <span aria-hidden="true">·</span></>}
          {comicChapters(series.chapterCount)}
        </p>
        {series.description && <p className="max-w-2xl text-sm leading-6 wrap-break-word whitespace-pre-wrap text-muted-foreground sm:text-base">{series.description}</p>}
      </ComicPageIntro>
      <section aria-labelledby="series-chapters" className={cn(comicWidth, "space-y-5 py-7 sm:py-9")}>
        <Link to="/decouvrir" search={{ vue: "series" }} className="inline-flex items-center gap-2 text-sm font-bold text-primary hover:underline">
          <ArrowLeft className="size-4" aria-hidden="true" /> Toutes les séries
        </Link>
        <h2 id="series-chapters" className="text-xl font-extrabold">Chapitres</h2>
        <Chapters seriesId={_id} />
      </section>
    </main>
  );
}

function Chapters({ seriesId }: { seriesId: Id<"series"> }) {
  const { results, status, loadMore } = usePaginatedQuery(api.comicSeries.chapters, { seriesId }, { initialNumItems: 12 });
  if (status === "LoadingFirstPage") return <ComicLoading label="Chargement des chapitres…" />;
  return (
    <>
      <div className={comicGrid}>{results.map((publication) => <PublicationCard key={publication._id} publication={publication} />)}</div>
      <ComicLoadMore status={status} onMore={() => loadMore(12)} />
    </>
  );
}
