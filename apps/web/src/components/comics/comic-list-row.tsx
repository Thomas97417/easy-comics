import { Link } from "@tanstack/react-router";
import { ArrowRight, BookOpen, CalendarDays, Files, Layers3 } from "lucide-react";
import { CompactCount } from "@/components/compact-count";
import { buttonVariants } from "@/components/ui/button";
import { comicChapters, comicPages, comicStatsTitle, formatComicDate, formatComicLikes, formatComicViews } from "@/lib/comic/format";
import { cn } from "@/lib/utils";
import { ChapterNumberLink, ChapterSeriesLink } from "./chapter-links";
import type { RecentChapterData, SeriesCardData } from "./comic-cards";
import { PublicationStats } from "./comic-stats";
import { PortraitCover } from "./publication-portrait";

type Item = SeriesCardData | RecentChapterData;
type RowProps = { item: Item; creatorPage?: boolean };
export const comicList = "grid grid-cols-1 gap-4";
const badge = "inline-flex shrink-0 items-center gap-1.5 rounded-md bg-accent px-2 py-1 text-[11px] leading-4 font-semibold text-accent-foreground sm:text-xs";
const action = cn(buttonVariants({ variant: "secondary" }), "h-9 gap-2 rounded-md px-3 font-semibold transition-colors max-lg:ml-auto sm:h-10 sm:px-4 sm:text-[13px] lg:w-full");
const rowLink = "absolute inset-0 z-10 rounded-xl focus-visible:outline-offset-2";

function RowInfo({ item, creatorPage }: RowProps) {
  const { creator } = item;
  const series = "chapterCount" in item;
  const compact = series && !creatorPage;
  const title = series ? item.title : item.series?.title ?? item.title;
  const date = series ? item.lastPublishedAt : item.publishedAt;

  return (
    <div className={cn("flex min-w-0 flex-col items-start gap-2", !compact && "sm:gap-2.5")}>
      <div className="flex max-w-full flex-wrap items-center gap-x-2.5 gap-y-1.5 sm:flex-nowrap">
        {series ? (
          <>
            <span className={badge}>
              <Layers3 aria-hidden="true" className="size-3.5" />
              <CompactCount count={item.chapterCount} format={comicChapters} />
            </span>
            {creatorPage && item.genre && <span className="text-xs font-medium text-muted-foreground sm:text-sm">{item.genre}</span>}
          </>
        ) : (
          <>
            <ChapterNumberLink chapter={item} className={cn(badge, "relative z-20 no-underline hover:underline")} />
            {item.title !== title && <span className="line-clamp-2 text-xs font-medium wrap-anywhere sm:text-sm">{item.title}</span>}
          </>
        )}
      </div>
      <h3 className={cn("comic-type line-clamp-2 max-w-full wrap-anywhere group-hover:text-primary",
        compact ? "text-xl xl:text-2xl" : "text-[clamp(1.25rem,3vw,2.125rem)]",
      )}>{title}</h3>
      <div className="flex max-w-full flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground sm:text-[13px]">
        {!creatorPage && creator && (
          <span className="min-w-0 truncate">
            Par <Link
              to="/createurs/$creatorId" params={{ creatorId: creator._id }}
              className="relative z-20 font-semibold text-foreground hover:text-primary hover:underline"
            >{creator.name}</Link>
          </span>
        )}
        {!series && (
          <span className="inline-flex items-center gap-1.5">
            <Files aria-hidden="true" className="size-3.5" />
            {item.webtoon ? "Webtoon" : <CompactCount count={item.pageCount} format={comicPages} />}
          </span>
        )}
        {date !== undefined && (
          <time className="inline-flex items-center gap-1.5" dateTime={new Date(date).toISOString()}>
            <CalendarDays aria-hidden="true" className="size-3.5" />
            <span><span className={cn("sr-only", !compact && "sm:not-sr-only")}>{series ? "Dernière parution le " : "Publié le "}</span>{formatComicDate(date, true)}</span>
          </time>
        )}
      </div>
    </div>
  );
}

function RowActions({ item }: { item: Item }) {
  const series = "chapterCount" in item;
  const likes = formatComicLikes(item.likeCount);
  const views = formatComicViews(item.viewCount);
  return (
    <div className="@container/actions col-span-full flex flex-wrap items-center justify-between gap-2 border-t pt-3 lg:col-span-1 lg:col-start-3 lg:row-start-1 lg:flex-col lg:justify-center lg:gap-4 lg:self-stretch lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
      <PublicationStats publication={item} className="gap-x-3 sm:gap-x-5 sm:text-sm lg:justify-center lg:gap-x-3 lg:text-[13px]" />
      {series ? (
        <Link
          to="/series/$seriesId" params={{ seriesId: item._id }}
          aria-label={`Voir la série ${item.title} · ${views}, ${likes}, ${comicChapters(item.chapterCount)}`}
          className={cn(action, "after:absolute after:inset-0 after:z-10 after:rounded-xl")}
        >
          Voir la série <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      ) : (
        <Link
          to="/publications/$publicationId" params={{ publicationId: item._id }}
          aria-label={`Lire le chapitre ${item.series?.chapter ?? 1} · ${item.series?.title ?? item.title}`}
          className={cn(action, "relative z-20")}
        >
          <BookOpen className="size-4" aria-hidden="true" /><span>Lire<span className="hidden @min-[21rem]/actions:inline lg:inline"> le chapitre</span></span>
        </Link>
      )}
    </div>
  );
}

export function ComicListRow({ item, creatorPage }: RowProps) {
  const series = "chapterCount" in item;
  const compact = series && !creatorPage;
  return (
    <article title={comicStatsTitle(item)} className={cn(
      "group relative isolate grid min-w-0 grid-cols-[clamp(5rem,24vw,7.5rem)_minmax(0,1fr)] items-center gap-3 rounded-xl border bg-card p-3",
      "hover:border-primary/40 focus-within:border-ring motion-safe:transition-colors",
      compact
        ? "sm:grid-cols-[7rem_minmax(0,1fr)] sm:gap-4 lg:grid-cols-[clamp(7rem,10vw,8rem)_minmax(0,1fr)_10.5rem] lg:pr-4"
        : "sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-5 sm:p-4 lg:grid-cols-[clamp(13rem,20vw,17rem)_minmax(0,1fr)_15rem] lg:gap-6 lg:pr-6",
    )}>
      {!series && <ChapterSeriesLink chapter={item} className={rowLink} />}
      <PortraitCover webtoon={item.webtoon} cover={item.cover} series={series} wide className={cn("rounded-lg", compact && "sm:aspect-[4/5]")} />
      <div className="contents min-w-0 sm:block">
        <RowInfo item={item} creatorPage={creatorPage} />
        {item.description?.trim() && (
          <p className={cn("col-span-full line-clamp-2 max-w-2xl text-[13px] leading-5 wrap-anywhere text-muted-foreground",
            compact ? "sm:mt-2" : "sm:mt-3 sm:text-sm sm:leading-6",
          )}>
            {item.description}
          </p>
        )}
      </div>
      <RowActions item={item} />
    </article>
  );
}
