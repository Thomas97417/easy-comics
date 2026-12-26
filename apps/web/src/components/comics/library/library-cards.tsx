import type { api } from "@my-better-t-app/backend/convex/_generated/api";
import { Link } from "@tanstack/react-router";
import type { PaginatedQueryItem } from "convex/react";
import { ArrowRight, BookOpen, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { comicChapters, comicTime, formatComicDate } from "@/lib/comic/format";
import { readingSummary, type Reading } from "@/lib/comic/reading-summary";
import { cn } from "@/lib/utils";
import { PortraitStats } from "../publication-portrait";
import { ReadingProgressBar } from "../reading-progress-bar";
import { LibraryCard, LibraryCardBody, LibraryCardTitle, libraryLink } from "./library-card-layout";

type Series = PaginatedQueryItem<typeof api.comicLibrary.list>;
type Chapter = PaginatedQueryItem<typeof api.comicLibrary.history>;
const actionStyle = "inline-flex items-center justify-center gap-1 text-xs font-semibold text-primary @min-[12rem]:text-[13px]";
const arrow = "size-3.5 shrink-0 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5";
const metadata = "flex-nowrap gap-x-1 @min-[12rem]:text-[13px]";

function ResumeCard({ item, list, label, news, children }: {
  item: Reading | Series;
  list: boolean;
  label: string;
  news?: string;
  children: ReactNode;
}) {
  return (
    <LibraryCard item={item} list={list}>
      <Link to="/publications/$publicationId" params={{ publicationId: item.publicationId }} aria-label={label} className={libraryLink}>
        <LibraryCardBody item={item} list={list} series news={news}>
          <LibraryCardTitle title={item.title} list={list} />
          {children}
        </LibraryCardBody>
      </Link>
    </LibraryCard>
  );
}

export function LibraryReading({ item, list }: { item: Reading; list: boolean }) {
  const { title, chapter, chapterCount, chapterTitle, webtoon } = item;
  const summary = readingSummary(item, { includeProgress: list });
  const { action, ariaLabel, chapterLabel, news, page, percent, progress } = summary;
  return (
    <ResumeCard item={item} list={list} label={ariaLabel} news={news}>
      <PortraitStats className={cn(metadata, list && "mt-1 justify-start")}>
        <span className={list ? "line-clamp-2 wrap-anywhere" : "truncate"} title={chapterTitle === title ? chapterLabel : `${chapterLabel} · ${chapterTitle}`}>
          {list && webtoon && "Webtoon · "}Ch. {chapter}{chapterCount ? `/${chapterCount}` : ""}
          {page && ` · p. ${page}`}
          {chapterTitle !== title && ` · ${chapterTitle}`}
        </span>
      </PortraitStats>
      {list && news && <span className="text-xs font-semibold text-primary">{news}</span>}
      {list && (
        <div className="@container/progress flex max-w-80 items-center gap-2 pt-1.5">
          <span className={cn(actionStyle, "whitespace-nowrap @max-[10rem]/progress:text-xs")}>
            {action}<ArrowRight className={cn(arrow, "@max-[10rem]/progress:hidden")} aria-hidden="true" />
          </span>
          <span title={progress} className="flex min-w-0 flex-1 items-center gap-1.5 text-xs font-medium whitespace-nowrap tabular-nums">
            <ReadingProgressBar title={title} summary={summary} className="flex-1" />
            {percent} %
          </span>
        </div>
      )}
    </ResumeCard>
  );
}

export function LibrarySeries({ item, list }: { item: Series; list: boolean }) {
  const { seriesId, title, webtoon, publicationId, chapter, chapterCount, resume, finished } = item;
  if (resume && !list) return (
    <ResumeCard item={item} list={list} label={`Reprendre ${title}, Chapitre ${chapter}`}>
      <PortraitStats className={metadata}>Chapitre {chapter}</PortraitStats>
    </ResumeCard>
  );
  const action = resume ? `Reprendre · Ch. ${chapter}` : finished ? "Relire" : "Lire";
  return (
    <LibraryCard item={item} list={list}>
      <LibraryCardBody item={item} list={list} series>
        <Link to="/series/$seriesId" params={{ seriesId }}
          className="after:absolute after:inset-0 after:rounded-xl focus-visible:after:outline-2 focus-visible:after:outline-offset-4 focus-visible:after:outline-ring">
          <LibraryCardTitle title={title} list={list} />
          <PortraitStats className={cn(metadata, list && "mt-1 justify-start")}>
            <BookOpen className={cn("size-3.5 shrink-0", list && webtoon && "max-sm:hidden")} aria-hidden="true" />
            <span>{list && webtoon && "Webtoon · "}{comicChapters(chapterCount)}</span>
          </PortraitStats>
        </Link>
        <Link to="/publications/$publicationId" params={{ publicationId }} aria-label={`${action} · ${title}`}
          className={cn(actionStyle, "relative min-h-7 rounded-md hover:underline focus-visible:outline-offset-2 pointer-coarse:min-h-11",
            list ? "self-start" : "mt-auto")}>
          {action}<ArrowRight className={arrow} aria-hidden="true" />
        </Link>
      </LibraryCardBody>
    </LibraryCard>
  );
}

export function LibraryChapter({ item, history, list }: { item: Chapter; history: boolean; list: boolean }) {
  const { publicationId, chapter, title, chapterTitle, date, webtoon } = item;
  return (
    <LibraryCard item={item} list={list}>
      <Link to="/publications/$publicationId" params={{ publicationId }} className={cn(libraryLink, list && "items-center gap-2")}>
        <LibraryCardBody item={item} list={list}>
          <LibraryCardTitle title={title} list={list} />
          {chapter && <p className={cn("mt-1 text-xs @min-[12rem]:text-[13px]", list ? "line-clamp-2 wrap-anywhere" : "truncate text-muted-foreground")}>
            {list && webtoon && "Webtoon · "}Chapitre {chapter}{chapterTitle !== title && ` · ${chapterTitle}`}
          </p>}
          <time dateTime={new Date(date).toISOString()} className="mt-1 block text-xs text-muted-foreground">
            {history ? "Ouvert" : "Publié"} le {formatComicDate(date, true)}{history && ` à ${comicTime.format(date)}`}
          </time>
        </LibraryCardBody>
        {list && <ChevronRight aria-hidden="true" className="hidden size-5 text-muted-foreground group-hover:text-primary sm:block" />}
      </Link>
    </LibraryCard>
  );
}
