import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { resumePosition, showsLastPage } from "@my-better-t-app/backend/reading-position";
import { useHydrated } from "@tanstack/react-router";
import { useConvexAuth, usePaginatedQuery, useQueries, type PaginationStatus, type RequestForQueries } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { ComicLoadMore, comicWidth } from "@/components/comics/comic-layout";
import { Button } from "@/components/ui/button";
import { localSeriesProgress, subscribeToProgress } from "@/lib/comic/reading-progress";
import { cn } from "@/lib/utils";
import { ReadingCard, type Reading } from "./reading-card";

const pageSize = 6;
const previewSize = 2;

export function ContinueReading() {
  const hydrated = useHydrated();
  const { isAuthenticated, isLoading } = useConvexAuth();
  if (!hydrated || isLoading) return null;
  return isAuthenticated ? <AccountReadings /> : <GuestReadings />;
}

function AccountReadings() {
  const { results, status, loadMore } = usePaginatedQuery(api.comicReading.list, {}, { initialNumItems: pageSize });
  return <ReadingShelf items={results} status={status} loadMore={() => loadMore(pageSize)} />;
}

function GuestReadings() {
  const [bookmarks, setBookmarks] = useState(localSeriesProgress);
  const [count, setCount] = useState(pageSize);
  useEffect(() => subscribeToProgress(() => setBookmarks(localSeriesProgress())), []);

  const visible = useMemo(() => bookmarks.slice(0, count), [bookmarks, count]);
  const requests = useMemo(() => {
    const queries: RequestForQueries = {};
    for (let i = 0; i < visible.length; i += pageSize) {
      const batch = visible.slice(i, i + pageSize);
      const publicationIds = batch.filter((entry) => !entry.completedThrough).map((entry) => entry.publicationId);
      const after = batch.flatMap(({ seriesId, completedThrough }) =>
        completedThrough ? [{ seriesId, chapter: completedThrough }] : []);
      queries[i] = {
        query: api.comicReading.chapters,
        args: {
          publicationIds,
          ...(after.length > 0 && { after }),
          ...(batch.some((entry) => entry.legacy) && { includeNext: true }),
        },
      };
    }
    return queries;
  }, [visible]);
  const pages = useQueries(requests);
  const chapters = new Map<string, FunctionReturnType<typeof api.comicReading.chapters>[number]>();
  let loading = false;
  for (const page of Object.values(pages)) {
    if (page === undefined) {
      loading = true;
      break;
    }
    if (page instanceof Error) continue;
    for (const card of page) chapters.set(card.seriesId, card);
  }
  const items = visible.flatMap<Reading>((bookmark) => {
    const { seriesId, publicationId, completedThrough, nextWasAvailable, legacy } = bookmark;
    const card = chapters.get(seriesId);
    if (!card || (completedThrough ? card.chapter <= completedThrough : card.publicationId !== publicationId)) return [];
    if (legacy && showsLastPage(legacy, card.pageCount)) {
      if (!card.next) return [];
      const available = card.next.publishedAt <= (legacy.updatedAt ?? 0);
      return [{ ...card.next, ...resumePosition(bookmark, card.chapter, available) }];
    }
    return [{ ...card, ...resumePosition(bookmark, completedThrough, nextWasAvailable) }];
  });
  const status = loading ? "LoadingMore" : count < bookmarks.length ? "CanLoadMore" : "Exhausted";
  return <ReadingShelf items={items} status={status} loadMore={() => setCount(count + pageSize)} />;
}

type ShelfProps = { items: Reading[]; status: PaginationStatus; loadMore: () => void };

function ReadingShelf({ items, status, loadMore }: ShelfProps) {
  const [expanded, setExpanded] = useState(false);
  // Une page peut ne contenir que des séries terminées ou des chapitres retirés.
  useEffect(() => {
    if (items.length <= previewSize && status === "CanLoadMore") loadMore();
  }, [items.length, status, loadMore]);
  if (!items.length) return null;
  const ToggleIcon = expanded ? ChevronUp : ChevronDown;
  // Une parution récente peut concerner une série lue il y a longtemps.
  const ordered = [...items].sort((a, b) =>
    (b.isNewChapter ? b.publishedAt : 0) - (a.isNewChapter ? a.publishedAt : 0));
  const shown = expanded ? ordered : ordered.slice(0, previewSize);
  return (
    <section aria-labelledby="resume-title" className="border-b">
      <div className={cn(comicWidth, "py-7 sm:py-9")}>
        <div className="mb-4 flex items-center justify-between gap-3 sm:mb-5">
          <h2 id="resume-title" className="comic-type section-title text-[clamp(1.35rem,5.75vw,2.4rem)]">
            Reprendre la lecture
          </h2>
          {items.length > previewSize && (
            <Button
              variant="ghost" aria-expanded={expanded} aria-controls="reading-list"
              onClick={() => setExpanded(!expanded)} className="min-h-10 rounded-md font-semibold sm:text-sm"
            >
              {expanded ? "Réduire" : "Voir plus"} <ToggleIcon aria-hidden="true" />
            </Button>
          )}
        </div>
        <ul id="reading-list" className={cn("grid gap-4 sm:gap-6", shown.length > 1 && "md:grid-cols-2")}>
          {shown.map((item) => <ReadingCard key={item.seriesId} item={item} />)}
        </ul>
        {expanded && <ComicLoadMore status={status} onMore={loadMore} />}
      </div>
    </section>
  );
}
