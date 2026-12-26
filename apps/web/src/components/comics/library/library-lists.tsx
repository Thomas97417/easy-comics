import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { Link } from "@tanstack/react-router";
import { usePaginatedQuery, type PaginatedQueryItem, type PaginationStatus } from "convex/react";
import { usePaginatedQuery as useStreamPages } from "convex-helpers/react";
import type { FunctionArgs } from "convex/server";
import { ArrowRight, ChevronRight } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { ReadingCard } from "@/components/landing/reading-card";
import { buttonVariants } from "@/components/ui/button";
import { comicChapters, comicTime, formatComicDate } from "@/lib/comic/format";
import type { LibraryView } from "@/lib/comic/library";
import { cn } from "@/lib/utils";
import { ComicEmpty, ComicLoadMore, ComicLoading, comicButton } from "../comic-layout";
import { PortraitCover } from "../publication-portrait";
import { LibraryButton } from "./library-button";
import { sections } from "./navigation";

const pageSize = 12;
const covers = "grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 md:grid-cols-4 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5";
const cornerButton = "absolute top-2 right-2 size-9 rounded-lg border-white/25 bg-black/75 text-white hover:bg-black hover:text-white dark:border-white/25 dark:hover:bg-black";

function Results({ view, data, children, className = covers }: {
  view: LibraryView;
  data: { results: unknown[]; status: PaginationStatus; loadMore: (size: number) => void };
  children: ReactNode;
  className?: string;
}) {
  const { icon, empty, detail, title } = sections[view];
  const { status, results, loadMore } = data;
  // Les retraits et les fins de lecture peuvent laisser une page entière sans résultat.
  useEffect(() => {
    if (status === "CanLoadMore" && !results.length) loadMore(pageSize);
  }, [status, results.length, loadMore]);
  if (!results.length && status !== "Exhausted") return <ComicLoading label="Chargement de la bibliothèque…" />;
  if (!results.length) return (
    <ComicEmpty icon={icon} title={empty} detail={detail} action={
      <Link to="/decouvrir" search={{ vue: "series" }} className={cn(buttonVariants({ variant: "outline" }), comicButton, "mt-2")}>
        Découvrir les séries <ArrowRight aria-hidden="true" />
      </Link>
    } />
  );
  return (
    <>
      <ul aria-label={title} className={className}>{children}</ul>
      <ComicLoadMore status={status} onMore={() => loadMore(pageSize)} />
    </>
  );
}

export function CurrentReadings() {
  const data = usePaginatedQuery(api.comicReading.list, {}, { initialNumItems: pageSize });
  return (
    <Results view="en-cours" data={data}>
      {data.results.map(item => (
        <ReadingCard key={item.seriesId} item={item}>
          <LibraryButton seriesId={item.seriesId} title={item.title} compact className={cornerButton} />
        </ReadingCard>
      ))}
    </Results>
  );
}

type Series = PaginatedQueryItem<typeof api.comicLibrary.list>;

function LibrarySeries({ item }: { item: Series }) {
  const { seriesId, title, cover, webtoon, publicationId, chapter, chapterCount, resume, finished } = item;
  const action = resume ? `Reprendre · Ch. ${chapter}` : finished ? "Relire" : "Lire";
  return (
    <li className="relative flex min-w-0 flex-col overflow-hidden rounded-xl border bg-card hover:border-primary/60">
      <Link to="/series/$seriesId" params={{ seriesId }} className="group flex-1 focus-visible:-outline-offset-2">
        <PortraitCover cover={cover} series webtoon={webtoon} className="aspect-[5/6] rounded-none border-0" />
        <div className="p-3 pb-1 sm:p-3.5 sm:pb-1">
          <h3 className="line-clamp-2 text-[15px] leading-tight font-bold wrap-anywhere group-hover:text-primary sm:text-base">{title}</h3>
          <p className="mt-1 text-xs text-muted-foreground">{comicChapters(chapterCount)}</p>
        </div>
      </Link>
      <LibraryButton seriesId={seriesId} title={title} compact className={cornerButton} />
      <Link to="/publications/$publicationId" params={{ publicationId }} aria-label={`${action} · ${title}`}
        className="flex min-h-11 items-center justify-between gap-1 px-3 py-2.5 text-xs font-bold text-primary hover:underline focus-visible:-outline-offset-2 sm:px-3.5 sm:text-[13px]">
        {action}<ArrowRight className="size-4 shrink-0" aria-hidden="true" />
      </Link>
    </li>
  );
}

export function SeriesShelf({ view, shelf }: {
  view: LibraryView;
  shelf: FunctionArgs<typeof api.comicLibrary.list>["shelf"];
}) {
  const data = usePaginatedQuery(api.comicLibrary.list, { shelf }, { initialNumItems: pageSize });
  return (
    <Results view={view} data={data}>
      {data.results.map(item => <LibrarySeries key={item.seriesId} item={item} />)}
    </Results>
  );
}

export function ChapterShelf({ view }: { view: "historique" | "nouveautes" }) {
  const history = view === "historique";
  const data = useStreamPages(history ? api.comicLibrary.history : api.comicLibrary.unread, {}, { initialNumItems: pageSize });
  return (
    <Results view={view} data={data} className="divide-y rounded-xl border bg-card">
      {data.results.map(({ publicationId, seriesId, chapter, title, chapterTitle, cover, date }) => (
        <li key={publicationId} className="flex items-center gap-1 px-3 sm:gap-3 sm:px-5">
          <Link to="/publications/$publicationId" params={{ publicationId }}
            className="group flex min-w-0 flex-1 items-center gap-3 rounded-md py-3 sm:gap-5">
            <PortraitCover cover={cover} className="w-14 shrink-0 rounded-md sm:w-16" />
            <div className="min-w-0 flex-1">
              <h3 className="truncate text-sm font-bold group-hover:text-primary sm:text-base">{title}</h3>
              {chapter && <p className="mt-0.5 truncate text-sm">Chapitre {chapter}{chapterTitle !== title && ` · ${chapterTitle}`}</p>}
              <time dateTime={new Date(date).toISOString()} className="mt-1 block text-xs text-muted-foreground">
                {history ? "Ouvert" : "Publié"} le {formatComicDate(date, true)}{history && ` à ${comicTime.format(date)}`}
              </time>
            </div>
            <ChevronRight aria-hidden="true" className="hidden size-5 text-muted-foreground group-hover:text-primary sm:block" />
          </Link>
          {seriesId && <LibraryButton seriesId={seriesId} title={title} compact />}
        </li>
      ))}
    </Results>
  );
}
