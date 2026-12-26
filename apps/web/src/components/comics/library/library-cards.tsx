import type { api } from "@my-better-t-app/backend/convex/_generated/api";
import { Link } from "@tanstack/react-router";
import type { PaginatedQueryItem } from "convex/react";
import { ArrowRight, ChevronRight } from "lucide-react";
import { comicChapters, comicTime, formatComicDate } from "@/lib/comic/format";
import { cn } from "@/lib/utils";
import { PortraitCover } from "../publication-portrait";
import { LibraryButton } from "./library-button";

type Series = PaginatedQueryItem<typeof api.comicLibrary.list>;
type Chapter = PaginatedQueryItem<typeof api.comicLibrary.history>;
export const cornerButton = "absolute top-2 right-2 size-9 rounded-lg border-white/25 bg-black/75 text-white hover:bg-black hover:text-white dark:border-white/25 dark:hover:bg-black";
const gridCard = "relative flex min-w-0 flex-col overflow-hidden rounded-xl border bg-card hover:border-primary/60";
const gridCover = "aspect-[5/6] rounded-none border-0";
const listCover = "w-14 shrink-0 rounded-md sm:w-16";
const listLink = "flex min-w-0 flex-1 items-center gap-3 rounded-md py-3 sm:gap-5";

export function LibrarySeries({ item, list }: { item: Series; list: boolean }) {
  const { seriesId, title, cover, webtoon, publicationId, chapter, chapterCount, resume, finished } = item;
  const action = resume ? `Reprendre · Ch. ${chapter}` : finished ? "Relire" : "Lire";
  return (
    <li className={list ? "flex items-center gap-2 px-3 sm:gap-4 sm:px-5" : gridCard}>
      <Link to="/series/$seriesId" params={{ seriesId }} className={cn("group", list ? listLink : "flex-1 focus-visible:-outline-offset-2")}>
        <PortraitCover cover={cover} series webtoon={!list && webtoon} className={list ? listCover : gridCover} />
        <div className={list ? "min-w-0" : "p-3 pb-1 sm:p-3.5 sm:pb-1"}>
          <h3 className="line-clamp-2 text-[15px] leading-tight font-bold wrap-anywhere group-hover:text-primary sm:text-base">{title}</h3>
          <p className="mt-1 text-xs text-muted-foreground">{list && webtoon && "Webtoon · "}{comicChapters(chapterCount)}</p>
        </div>
      </Link>
      <Link to="/publications/$publicationId" params={{ publicationId }} aria-label={`${action} · ${title}`}
        className={cn("flex min-h-11 items-center justify-between gap-1 text-xs font-bold text-primary hover:underline sm:text-[13px]",
          list ? "max-sm:max-w-20" : "px-3 py-2.5 focus-visible:-outline-offset-2 sm:px-3.5")}>
        {action}<ArrowRight className={cn("size-4 shrink-0", list && "max-sm:hidden")} aria-hidden="true" />
      </Link>
      <LibraryButton seriesId={seriesId} title={title} compact className={list ? undefined : cornerButton} />
    </li>
  );
}

export function LibraryChapter({ item, history, list }: { item: Chapter; history: boolean; list: boolean }) {
  const { publicationId, seriesId, chapter, title, chapterTitle, cover, date } = item;
  return (
    <li className={list ? "flex items-center gap-1 px-3 sm:gap-3 sm:px-5" : gridCard}>
      <Link to="/publications/$publicationId" params={{ publicationId }}
        className={cn("group", list ? listLink : "flex-1 focus-visible:-outline-offset-2")}>
        <PortraitCover cover={cover} className={list ? listCover : gridCover} />
        <div className={list ? "min-w-0 flex-1" : "p-3 sm:p-3.5"}>
          <h3 className="truncate text-sm font-bold group-hover:text-primary sm:text-base">{title}</h3>
          {chapter && <p className="mt-0.5 truncate text-sm">Chapitre {chapter}{chapterTitle !== title && ` · ${chapterTitle}`}</p>}
          <time dateTime={new Date(date).toISOString()} className="mt-1 block text-xs text-muted-foreground">
            {history ? "Ouvert" : "Publié"} le {formatComicDate(date, true)}{history && ` à ${comicTime.format(date)}`}
          </time>
        </div>
        {list && <ChevronRight aria-hidden="true" className="hidden size-5 text-muted-foreground group-hover:text-primary sm:block" />}
      </Link>
      {seriesId && <LibraryButton seriesId={seriesId} title={title} compact className={list ? undefined : cornerButton} />}
    </li>
  );
}
