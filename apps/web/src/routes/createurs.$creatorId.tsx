import { convexQuery } from "@convex-dev/react-query";
import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { usePaginatedQuery } from "convex/react";
import { Layers3 } from "lucide-react";
import { useState } from "react";
import { SeriesCard, seriesGrid } from "@/components/comics/comic-cards";
import { ComicEmpty, ComicLoading, ComicLoadMore, ComicMissing, comicWidth } from "@/components/comics/comic-layout";
import { CreatorHeader } from "@/components/comics/creators/creator-header";
import { LayoutToggle, type CollectionLayout } from "@/components/comics/layout-toggle";
import { cn } from "@/lib/utils";

const creatorQuery = (creatorId: string) => convexQuery(api.comicPublications.creator, { creatorId });

export const Route = createFileRoute("/createurs/$creatorId")({
  loader: async ({ context, params }) => {
    const creator = await context.queryClient.ensureQueryData(creatorQuery(params.creatorId));
    return creator?.name ?? "Profil créateur";
  },
  head: ({ loaderData }) => ({ meta: [{ title: `${loaderData} — Trame` }] }),
  component: CreatorPage,
});

function CreatorPage() {
  const { creatorId } = Route.useParams();
  const { data: creator } = useSuspenseQuery(creatorQuery(creatorId));
  const [layout, setLayout] = useState<CollectionLayout>("grid");
  const { results, status, loadMore } = usePaginatedQuery(
    api.comicSeries.listByCreator, creator ? { creatorId: creator._id } : "skip", { initialNumItems: 15 },
  );
  if (!creator) return <ComicMissing title="Profil introuvable" />;

  return (
    <main>
      <CreatorHeader key={creator._id} creator={creator} series={results} />
      <section aria-labelledby="creator-series" className={cn(comicWidth, "space-y-5 pt-7 pb-14 sm:pt-10 sm:pb-20")}>
        <div className="flex items-center justify-between gap-4">
          <h2 id="creator-series" className="comic-type section-title text-3xl sm:text-4xl">Séries</h2>
          {results.length > 0 && (
            <div className="rounded-lg border bg-card p-1">
              <LayoutToggle label="Affichage des séries" value={layout} onChange={setLayout} />
            </div>
          )}
        </div>
        {status === "LoadingFirstPage" ? <ComicLoading label="Chargement des séries…" /> : results.length ? (
          <div className={layout === "grid" ? seriesGrid : "divide-y"}>
            {results.map((series) => <SeriesCard key={series._id} series={series} layout={layout} variant="creator" />)}
          </div>
        ) : <ComicEmpty icon={Layers3} title="Aucune série publiée" />}
        <ComicLoadMore status={status} onMore={() => loadMore(15)} />
      </section>
    </main>
  );
}
