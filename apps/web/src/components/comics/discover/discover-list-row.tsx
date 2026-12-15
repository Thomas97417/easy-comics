import { Link } from "@tanstack/react-router";
import { ArrowRight, BookOpen, CalendarDays, Eye, Files, Heart, Layers3, MessageCircle } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { comicChapters, comicNumber, comicPages, formatComicDate, formatComicViews } from "@/lib/comic/format";
import { cn } from "@/lib/utils";
import { ChapterNumberLink, ChapterSeriesLink } from "../chapter-links";
import type { PublicationCardData } from "../comic-cards";
import { PortraitCover } from "../publication-portrait";
import type { DiscoverSeries } from "./discover-series-card";

type Item = DiscoverSeries | PublicationCardData;
const badge = "inline-flex shrink-0 items-center gap-1.5 rounded-md bg-accent px-2 py-1 text-[11px] leading-4 font-semibold text-accent-foreground sm:text-xs";
const action = cn(buttonVariants({ variant: "secondary" }), "h-9 gap-2 rounded-md px-3 font-semibold transition-colors sm:h-10 sm:px-4 sm:text-[13px] lg:w-full");
const rowLink = "absolute inset-0 z-10 rounded-xl focus-visible:outline-offset-2";

function RowInfo({ item }: { item: Item }) {
  const { creator } = item;
  const series = "chapterCount" in item;
  const title = series ? item.title : item.series?.title ?? item.title;
  const date = series ? item.lastPublishedAt : item.publishedAt;

  return (
    <div className="flex min-w-0 flex-col items-start gap-2 sm:gap-2.5">
      <div className="flex max-w-full flex-wrap items-center gap-x-2.5 gap-y-1.5 sm:flex-nowrap">
        {series ? (
          <span className={badge}><Layers3 aria-hidden="true" className="size-3.5" />{comicChapters(item.chapterCount)}</span>
        ) : (
          <>
            <ChapterNumberLink chapter={item} className={cn(badge, "relative z-20 no-underline hover:underline")} />
            {item.title !== title && <span className="line-clamp-2 text-xs font-medium wrap-anywhere sm:text-sm">{item.title}</span>}
          </>
        )}
      </div>
      <h3 className="comic-type line-clamp-2 max-w-full text-[clamp(1.25rem,3vw,2.125rem)] wrap-anywhere group-hover:text-primary">{title}</h3>
      <div className="flex max-w-full flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground sm:text-[13px]">
        {creator && (
          <span className="min-w-0 truncate">
            Par <Link
              to="/createurs/$creatorId" params={{ creatorId: creator._id }}
              className="relative z-20 font-semibold text-foreground hover:text-primary hover:underline"
            >{creator.name}</Link>
          </span>
        )}
        {!series && (
          <span className="inline-flex items-center gap-1.5"><Files aria-hidden="true" className="size-3.5" />{comicPages(item.pageCount)}</span>
        )}
        {date !== undefined && (
          <time className="inline-flex items-center gap-1.5" dateTime={new Date(date).toISOString()}>
            <CalendarDays aria-hidden="true" className="size-3.5" />
            <span><span className="sr-only sm:not-sr-only">{series ? "Dernière parution le " : "Publié le "}</span>{formatComicDate(date, true)}</span>
          </time>
        )}
      </div>
    </div>
  );
}

function RowActions({ item }: { item: Item }) {
  const series = "chapterCount" in item;
  const likes = `${comicNumber.format(item.likeCount)} mention${item.likeCount > 1 ? "s" : ""} J’aime`;
  const views = series && item.viewCount !== undefined ? formatComicViews(item.viewCount) : "Vues indisponibles";
  return (
    <div className="col-span-full flex flex-wrap items-center justify-between gap-2 border-t pt-3 lg:col-span-1 lg:col-start-3 lg:row-start-1 lg:flex-col lg:justify-center lg:gap-4 lg:self-stretch lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium tabular-nums sm:text-[13px] lg:justify-center">
        {series && (
          <span className="inline-flex items-center gap-1.5" title={views}>
            <Eye className="size-4 text-muted-foreground" aria-hidden="true" />
            <span className="sr-only">{views}</span>
            <span aria-hidden="true">
              {item.viewCount === undefined ? "–" : (
                <><span className="sm:hidden">{comicNumber.format(item.viewCount)}</span><span className="hidden sm:inline">{views}</span></>
              )}
            </span>
          </span>
        )}
        <span className="inline-flex items-center gap-1.5" title={likes}>
          <Heart className="size-4 text-muted-foreground" aria-hidden="true" />
          {comicNumber.format(item.likeCount)}<span className="sr-only sm:not-sr-only">J’aime</span>
        </span>
        {!series && (
          <span className="inline-flex items-center gap-1.5">
            <MessageCircle className="size-4 text-muted-foreground" aria-hidden="true" />
            {comicNumber.format(item.commentCount)}<span className="sr-only sm:not-sr-only">commentaire{item.commentCount > 1 && "s"}</span>
          </span>
        )}
      </div>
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
          <BookOpen className="size-4" aria-hidden="true" /><span>Lire<span className="hidden min-[380px]:inline"> le chapitre</span></span>
        </Link>
      )}
    </div>
  );
}

export function DiscoverListRow({ item }: { item: Item }) {
  const series = "chapterCount" in item;
  return (
    <article className={cn(
      "group relative isolate grid min-w-0 grid-cols-[clamp(5rem,24vw,7.5rem)_minmax(0,1fr)] items-center gap-3 rounded-xl border bg-card p-3",
      "hover:border-primary/40 focus-within:border-ring motion-safe:transition-colors sm:gap-5 sm:p-4 lg:gap-6 lg:pr-6",
      series ? "lg:grid-cols-[8rem_minmax(0,1fr)_15rem]" : "sm:grid-cols-[12rem_minmax(0,1fr)] lg:grid-cols-[clamp(13rem,20vw,17rem)_minmax(0,1fr)_15rem]",
    )}>
      {!series && <ChapterSeriesLink chapter={item} className={rowLink} />}
      <PortraitCover cover={item.cover} series={series} className={cn("rounded-lg", !series && "aspect-[4/5] sm:aspect-[16/10]")} />
      <div className="contents min-w-0 sm:block">
        <RowInfo item={item} />
        {item.description?.trim() && (
          <p className="col-span-full line-clamp-2 max-w-2xl text-[13px] leading-5 wrap-anywhere text-muted-foreground sm:mt-3 sm:text-sm sm:leading-6">
            {item.description}
          </p>
        )}
      </div>
      <RowActions item={item} />
    </article>
  );
}
