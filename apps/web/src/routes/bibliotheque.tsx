import { createFileRoute, Link } from "@tanstack/react-router";
import { useConvexAuth } from "convex/react";
import { Bell } from "lucide-react";
import { useState } from "react";
import { ActiveFilters, CollectionFilters } from "@/components/comics/collection-filters";
import { ComicCollectionHeader, ComicCollectionPage, ComicLoading } from "@/components/comics/comic-layout";
import { LayoutToggle, type CollectionLayout } from "@/components/comics/layout-toggle";
import { CollectionEditor, Collections } from "@/components/comics/library/collections";
import { ChapterShelf, CurrentReadings, SeriesShelf, type LibraryDisplay } from "@/components/comics/library/library-lists";
import { LibraryNavigation, sections } from "@/components/comics/library/navigation";
import { librarySearch, type LibraryView } from "@/lib/comic/library";
import { followedSeriesLink } from "@/lib/comic/notifications";
import type { FormatFilter } from "@/lib/comic/series-sort";

export const Route = createFileRoute("/bibliotheque")({
  validateSearch: librarySearch,
  head: () => ({ meta: [{ title: "Ma bibliothèque — Trame" }] }),
  component: LibraryPage,
});

const shelves = { "plus-tard": "later", terminees: "finished", favoris: "favorite", suivies: "following" } as const;

function Shelf({ view, display }: { view: Exclude<LibraryView, "collections">; display: LibraryDisplay }) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="comic-type section-title text-2xl sm:text-3xl">{sections[view].title}</h2>
        {view === "suivies" && (
          <Link {...followedSeriesLink} className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline">
            <Bell className="size-4" aria-hidden="true" />Gérer les alertes
          </Link>
        )}
      </div>
      {view === "terminees" && <p className="text-sm text-muted-foreground">
        Vous avez lu le dernier chapitre disponible. À la prochaine parution, la série reviendra dans « En cours ».
      </p>}
      {view === "en-cours" ? <CurrentReadings display={display} /> : view === "historique" || view === "nouveautes"
        ? <ChapterShelf view={view} display={display} /> : <SeriesShelf view={view} shelf={shelves[view]} display={display} />}
    </>
  );
}

function LibraryPage() {
  const { vue = "en-cours", collection } = Route.useSearch();
  const { isAuthenticated } = useConvexAuth();
  const [format, setFormat] = useState<FormatFilter>();
  const [layout, setLayout] = useState<CollectionLayout>();
  const chapters = vue === "historique" || vue === "nouveautes";
  const display: LibraryDisplay = { format, layout: layout ?? (chapters ? "list" : "grid") };
  const canFilter = vue !== "collections" || !!collection;
  return (
    <ComicCollectionPage className="pt-4 pb-12 sm:pt-7 sm:pb-16">
      <ComicCollectionHeader title="Ma bibliothèque">
        {canFilter && <CollectionFilters label="Filtrer la bibliothèque" format={format} onFormatChange={setFormat} />}
        <LayoutToggle label="Affichage de la bibliothèque" value={display.layout} onChange={setLayout} segmented />
        <CollectionEditor disabled={!isAuthenticated} />
      </ComicCollectionHeader>
      {canFilter && <ActiveFilters format={format} onClear={() => setFormat(undefined)} />}
      <div className="grid items-start gap-6 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-10">
        <LibraryNavigation active={vue} />
        <section key={vue} aria-label={sections[vue].title} className="min-w-0 space-y-5 sm:space-y-6">
          {!isAuthenticated ? <ComicLoading /> : vue === "collections"
            ? <Collections selected={collection} display={display} /> : <Shelf view={vue} display={display} />}
        </section>
      </div>
    </ComicCollectionPage>
  );
}
