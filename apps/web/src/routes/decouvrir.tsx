import { createFileRoute, Link } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { usePaginatedQuery } from "convex/react";
import { BookOpen, Layers3 } from "lucide-react";
import { useState } from "react";
import { comicGrid, PublicationCard, SeriesCard, seriesGrid } from "@/components/comics/comic-cards";
import { ComicCollectionPage, ComicEmpty, ComicLoading, ComicLoadMore, comicHeadline } from "@/components/comics/comic-layout";
import { LayoutToggle, type CollectionLayout } from "@/components/comics/layout-toggle";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/decouvrir")({
  validateSearch: (search: Record<string, unknown>): { vue?: "series" } =>
    search.vue === "series" ? { vue: "series" } : {},
  head: () => ({ meta: [{ title: "Catalogue — Trame" }] }),
  component: DiscoverPage,
});

const tabs = [
  { label: "Publications", vue: undefined },
  { label: "Séries", vue: "series" },
] as const;

function DiscoverPage() {
  const { vue } = Route.useSearch();
  const [layout, setLayout] = useState<CollectionLayout>("grid");
  return (
    <ComicCollectionPage className="pt-8 pb-14 sm:pt-12 sm:pb-20">
      <h1 className={cn(comicHeadline, "text-[clamp(3.5rem,9vw,8rem)]")}>Catalogue<span className="text-brand">.</span></h1>
      <div className="mt-5 mb-6 flex items-center justify-between gap-2 border-b sm:mt-8 sm:mb-8">
        <nav aria-label="Explorer le catalogue" className="flex gap-5 sm:gap-9">
          {tabs.map((tab) => (
            <Link
              key={tab.label} to="/decouvrir" search={{ vue: tab.vue }} activeOptions={{ exact: true }}
              className={cn(
                "-mb-px inline-flex min-h-13 items-center border-b-2 text-sm font-semibold hover:text-foreground sm:text-base",
                vue === tab.vue ? "border-brand" : "border-transparent text-muted-foreground",
              )}
            >
              {tab.label}
            </Link>
          ))}
        </nav>
        <LayoutToggle label="Affichage du catalogue" value={layout} onChange={setLayout} />
      </div>
      {vue === "series" ? <SeriesCatalog layout={layout} /> : <PublicationCatalog layout={layout} />}
    </ComicCollectionPage>
  );
}

function PublicationCatalog({ layout }: { layout: CollectionLayout }) {
  const { results, status, loadMore } = usePaginatedQuery(api.comicPublications.list, {}, { initialNumItems: 12 });
  if (status === "LoadingFirstPage") return <ComicLoading label="Chargement des publications…" />;
  if (!results.length) return <ComicEmpty icon={BookOpen} title="Aucune publication pour le moment" detail="Les BD de la communauté apparaîtront ici." />;
  return (
    <>
      <section aria-label="Publications de la communauté" className={layout === "list" ? "divide-y" : comicGrid}>
        {results.map((item) => <PublicationCard key={item._id} publication={item} layout={layout} />)}
      </section>
      <ComicLoadMore status={status} onMore={() => loadMore(12)} />
    </>
  );
}

function SeriesCatalog({ layout }: { layout: CollectionLayout }) {
  const { results, status, loadMore } = usePaginatedQuery(api.comicSeries.list, {}, { initialNumItems: 12 });
  if (status === "LoadingFirstPage") return <ComicLoading label="Chargement des séries…" />;
  if (!results.length) return <ComicEmpty icon={Layers3} title="Aucune série pour le moment" detail="Les séries apparaissent dès la publication de leur premier chapitre." />;
  return (
    <>
      <section aria-label="Séries de la communauté" className={layout === "list" ? "divide-y" : seriesGrid}>
        {results.map((item) => <SeriesCard key={item._id} series={item} layout={layout} />)}
      </section>
      <ComicLoadMore status={status} onMore={() => loadMore(12)} />
    </>
  );
}
