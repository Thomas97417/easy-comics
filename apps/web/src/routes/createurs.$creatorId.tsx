import { createFileRoute } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { Id } from "@my-better-t-app/backend/convex/_generated/dataModel";
import { usePaginatedQuery, useQuery } from "convex/react";
import { Layers3 } from "lucide-react";
import { SeriesCard, seriesGrid } from "@/components/comics/comic-cards";
import { ComicEmpty, ComicLoading, ComicLoadMore, ComicMissing, ComicPageIntro, comicWidth } from "@/components/comics/comic-layout";
import { FollowCreator } from "@/components/comics/community-actions";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/createurs/$creatorId")({
  head: () => ({ meta: [{ title: "Profil créateur — Trame" }] }),
  component: CreatorPage,
});

function CreatorPage() {
  const { creatorId } = Route.useParams();
  const creator = useQuery(api.comicPublications.creator, { creatorId });
  if (creator === undefined) return <main className={cn(comicWidth, "py-12")}><ComicLoading label="Chargement du profil…" /></main>;
  if (!creator) return <ComicMissing title="Profil introuvable" />;
  return (
    <main>
      <ComicPageIntro title={creator.name} actions={<FollowCreator creatorId={creator._id} viewer={creator.viewer} />} />
      <section aria-labelledby="creator-series" className={cn(comicWidth, "space-y-6 py-8 sm:py-12")}>
        <h2 id="creator-series" className="comic-type section-title text-3xl sm:text-4xl">Séries</h2>
        <CreatorSeries creatorId={creator._id} />
      </section>
    </main>
  );
}

function CreatorSeries({ creatorId }: { creatorId: Id<"creators"> }) {
  const { results, status, loadMore } = usePaginatedQuery(api.comicSeries.listByCreator, { creatorId }, { initialNumItems: 12 });
  if (status === "LoadingFirstPage") return <ComicLoading label="Chargement des séries…" />;
  if (!results.length) return <ComicEmpty icon={Layers3} title="Aucune série publiée" />;
  return (
    <>
      <div className={seriesGrid}>{results.map((series) => <SeriesCard key={series._id} series={series} />)}</div>
      <ComicLoadMore status={status} onMore={() => loadMore(12)} />
    </>
  );
}
