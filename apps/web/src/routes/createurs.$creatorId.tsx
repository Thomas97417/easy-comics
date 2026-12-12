import { createFileRoute } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { Id } from "@my-better-t-app/backend/convex/_generated/dataModel";
import { usePaginatedQuery, useQuery } from "convex/react";
import { comicGrid, PublicationCard } from "@/components/comics/comic-cards";
import { ComicLoading, ComicLoadMore, ComicMissing, ComicPageIntro, comicWidth } from "@/components/comics/comic-layout";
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
      <section aria-labelledby="creator-publications" className={cn(comicWidth, "space-y-6 py-8 sm:py-12")}>
        <h2 id="creator-publications" className="comic-type section-title text-3xl sm:text-4xl">Publications</h2>
        <CreatorPublications creatorId={creator._id} />
      </section>
    </main>
  );
}

function CreatorPublications({ creatorId }: { creatorId: Id<"creators"> }) {
  const { results, status, loadMore } = usePaginatedQuery(api.comicPublications.listByCreator, { creatorId }, { initialNumItems: 12 });
  if (status === "LoadingFirstPage") return <ComicLoading label="Chargement des publications…" />;
  return (
    <>
      <div className={comicGrid}>{results.map((publication) => <PublicationCard key={publication._id} publication={publication} />)}</div>
      <ComicLoadMore status={status} onMore={() => loadMore(12)} />
    </>
  );
}
