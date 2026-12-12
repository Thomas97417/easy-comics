import { createFileRoute, Link } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { usePaginatedQuery } from "convex/react";
import { BookOpen, Layers3 } from "lucide-react";
import { comicGrid, PublicationCard, SeriesCard, seriesGrid } from "@/components/comics/comic-cards";
import { ComicEmpty, ComicLoading, ComicLoadMore, ComicPageIntro, comicWidth } from "@/components/comics/comic-layout";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/decouvrir")({
  validateSearch: (search: Record<string, unknown>): { vue?: "series" } =>
    search.vue === "series" ? { vue: "series" } : {},
  head: () => ({ meta: [{ title: "Découvrir les BD — Easy Comics" }] }),
  component: DiscoverPage,
});

const sectionLink = "inline-flex min-h-11 items-center gap-2 border-b-2 px-2.5 text-sm font-bold sm:px-4";

function DiscoverPage() {
  const { vue } = Route.useSearch();
  const onSeries = vue === "series";
  return (
    <main>
      <ComicPageIntro title="Découvrir les BD">
        <p className="text-sm leading-6 text-muted-foreground sm:text-base">Parcourez les publications et suivez les histoires que vous aimez.</p>
      </ComicPageIntro>
      <div className={cn(comicWidth, "space-y-5 pb-12")}>
        <nav aria-label="Explorer le catalogue" className="flex gap-2 border-b pt-3 sm:gap-4">
          <Link
            to="/decouvrir" search={{ vue: undefined }} activeOptions={{ exact: true }}
            className={cn(sectionLink, onSeries ? "border-transparent text-muted-foreground" : "border-primary text-primary")}
          >
            <BookOpen className="size-4" aria-hidden="true" /> Publications
          </Link>
          <Link
            to="/decouvrir" search={{ vue: "series" }} activeOptions={{ exact: true }}
            className={cn(sectionLink, onSeries ? "border-primary text-primary" : "border-transparent text-muted-foreground")}
          >
            <Layers3 className="size-4" aria-hidden="true" /> Séries
          </Link>
        </nav>
        {onSeries ? <SeriesCatalog /> : <PublicationCatalog />}
      </div>
    </main>
  );
}

function PublicationCatalog() {
  const { results, status, loadMore } = usePaginatedQuery(api.comicPublications.list, {}, { initialNumItems: 12 });
  if (status === "LoadingFirstPage") return <ComicLoading label="Chargement des publications…" />;
  if (!results.length) return <ComicEmpty icon={BookOpen} title="Aucune publication pour le moment" detail="Les BD de la communauté apparaîtront ici." />;
  return (
    <>
      <section aria-label="Publications de la communauté" className={comicGrid}>
        {results.map((publication) => <PublicationCard key={publication._id} publication={publication} />)}
      </section>
      <ComicLoadMore status={status} onMore={() => loadMore(12)} />
    </>
  );
}

function SeriesCatalog() {
  const { results, status, loadMore } = usePaginatedQuery(api.comicSeries.list, {}, { initialNumItems: 12 });
  if (status === "LoadingFirstPage") return <ComicLoading label="Chargement des séries…" />;
  if (!results.length) return <ComicEmpty icon={Layers3} title="Aucune série pour le moment" detail="Les séries apparaissent dès la publication de leur premier chapitre." />;
  return (
    <>
      <section aria-label="Séries de la communauté" className={seriesGrid}>
        {results.map((series) => <SeriesCard key={series._id} series={series} />)}
      </section>
      <ComicLoadMore status={status} onMore={() => loadMore(12)} />
    </>
  );
}
