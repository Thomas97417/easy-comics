import { createFileRoute, Link } from "@tanstack/react-router";
import { useConvexAuth } from "convex/react";
import { Bell } from "lucide-react";
import { ComicLoading, ComicPageIntro, comicWidth } from "@/components/comics/comic-layout";
import { CollectionEditor, Collections } from "@/components/comics/library/collections";
import { ChapterShelf, CurrentReadings, SeriesShelf } from "@/components/comics/library/library-lists";
import { LibraryNavigation, sections } from "@/components/comics/library/navigation";
import { librarySearch, type LibraryView } from "@/lib/comic/library";
import { followedSeriesLink } from "@/lib/comic/notifications";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/bibliotheque")({
  validateSearch: librarySearch,
  head: () => ({ meta: [{ title: "Ma bibliothèque — Trame" }] }),
  component: LibraryPage,
});

const shelves = { "plus-tard": "later", terminees: "finished", favoris: "favorite", suivies: "following" } as const;

function Shelf({ view }: { view: Exclude<LibraryView, "collections"> }) {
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
      {view === "en-cours" ? <CurrentReadings /> : view === "historique" || view === "nouveautes"
        ? <ChapterShelf view={view} /> : <SeriesShelf view={view} shelf={shelves[view]} />}
    </>
  );
}

function LibraryPage() {
  const { vue = "en-cours", collection } = Route.useSearch();
  const { isAuthenticated } = useConvexAuth();
  return (
    <main>
      <ComicPageIntro title="Ma bibliothèque" actions={isAuthenticated && <CollectionEditor />} />
      <div className={cn(comicWidth, "grid items-start gap-6 py-6 sm:py-9 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-10")}>
        <LibraryNavigation active={vue} />
        <section key={vue} aria-label={sections[vue].title} className="min-w-0 space-y-5 sm:space-y-6">
          {!isAuthenticated ? <ComicLoading /> : vue === "collections"
            ? <Collections selected={collection} /> : <Shelf view={vue} />}
        </section>
      </div>
    </main>
  );
}
