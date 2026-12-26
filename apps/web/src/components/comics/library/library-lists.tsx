import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { Link } from "@tanstack/react-router";
import { usePaginatedQuery, type PaginationStatus } from "convex/react";
import { usePaginatedQuery as useStreamPages } from "convex-helpers/react";
import type { FunctionArgs } from "convex/server";
import { ArrowRight } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { ReadingCard } from "@/components/landing/reading-card";
import { buttonVariants } from "@/components/ui/button";
import type { LibraryView } from "@/lib/comic/library";
import { matchesReadingFormat, type FormatFilter } from "@/lib/comic/series-sort";
import { cn } from "@/lib/utils";
import { ComicEmpty, ComicLoadMore, ComicLoading, comicButton } from "../comic-layout";
import type { CollectionLayout } from "../layout-toggle";
import { LibraryButton } from "./library-button";
import { cornerButton, LibraryChapter, LibrarySeries } from "./library-cards";
import { sections } from "./navigation";

export type LibraryDisplay = { layout: CollectionLayout; format?: FormatFilter };
const pageSize = 12;
const covers = "grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 md:grid-cols-4 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5";

function Results<T extends { webtoon?: boolean }>({ view, data, display, children }: {
  view: LibraryView;
  data: { results: T[]; status: PaginationStatus; loadMore: (size: number) => void };
  display: LibraryDisplay;
  children: (item: T, list: boolean) => ReactNode;
}) {
  const { icon, empty, detail, title } = sections[view];
  const { status, results, loadMore } = data;
  const { format, layout } = display;
  const items = format ? results.filter(item => matchesReadingFormat(item, format)) : results;
  const list = layout === "list";
  const [minimum, setMinimum] = useState(1);
  // Une page entière peut être masquée par le filtre ou les retraits du catalogue.
  useEffect(() => {
    if (status === "CanLoadMore" && items.length < minimum) loadMore(pageSize);
  }, [status, items.length, minimum, loadMore]);
  if (!items.length && status !== "Exhausted") return <ComicLoading label="Chargement de la bibliothèque…" />;
  if (!items.length && format && results.length) return (
    <p role="status" className="py-8 text-center text-sm text-muted-foreground">Aucune lecture de ce format dans cette rubrique.</p>
  );
  if (!items.length) return (
    <ComicEmpty icon={icon} title={empty} detail={detail} action={
      <Link to="/decouvrir" search={{ vue: "series" }} className={cn(buttonVariants({ variant: "outline" }), comicButton, "mt-2")}>
        Découvrir les séries <ArrowRight aria-hidden="true" />
      </Link>
    } />
  );
  return (
    <>
      <ul aria-label={title} className={list ? "divide-y rounded-xl border bg-card" : covers}>
        {items.map(item => children(item, list))}
      </ul>
      <ComicLoadMore status={status} onMore={() => setMinimum(items.length + 1)} />
    </>
  );
}

export function CurrentReadings({ display }: { display: LibraryDisplay }) {
  const data = usePaginatedQuery(api.comicReading.list, {}, { initialNumItems: pageSize });
  return (
    <Results key={display.format} view="en-cours" data={data} display={display}>
      {(item, list) => (
        <ReadingCard key={item.seriesId} item={item} list={list}>
          <LibraryButton seriesId={item.seriesId} title={item.title} compact className={list ? undefined : cornerButton} />
        </ReadingCard>
      )}
    </Results>
  );
}

export function SeriesShelf({ view, shelf, display }: {
  view: LibraryView;
  shelf: FunctionArgs<typeof api.comicLibrary.list>["shelf"];
  display: LibraryDisplay;
}) {
  const data = usePaginatedQuery(api.comicLibrary.list, { shelf }, { initialNumItems: pageSize });
  return (
    <Results key={display.format} view={view} data={data} display={display}>
      {(item, list) => <LibrarySeries key={item.seriesId} item={item} list={list} />}
    </Results>
  );
}

export function ChapterShelf({ view, display }: { view: "historique" | "nouveautes"; display: LibraryDisplay }) {
  const history = view === "historique";
  const data = useStreamPages(history ? api.comicLibrary.history : api.comicLibrary.unread, {}, { initialNumItems: pageSize });
  return (
    <Results key={display.format} view={view} data={data} display={display}>
      {(item, list) => <LibraryChapter key={item.publicationId} item={item} history={history} list={list} />}
    </Results>
  );
}
