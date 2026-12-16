import { Link } from "@tanstack/react-router";
import type { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { ArrowUpRight, BookOpen, Layers3 } from "lucide-react";
import { CompactCount } from "@/components/compact-count";
import { comicEpisodes, comicChapters, comicPages, comicStatsTitle } from "@/lib/comic/format";
import { cn } from "@/lib/utils";
import { ChapterNumberLink, ChapterSeriesLink } from "./chapter-links";
import { ComicListRow } from "./comic-list-row";
import { ComicComments, ComicLikes, ComicViews } from "./comic-stats";
import type { CollectionLayout } from "./layout-toggle";
import { PublicationPortrait } from "./publication-portrait";

export type PublicationCardData = FunctionReturnType<typeof api.comicPublications.list>["page"][number];
export type RecentChapterData = FunctionReturnType<typeof api.comicPublications.latestBySeries>["page"][number];
export type SeriesCardData = FunctionReturnType<typeof api.comicSeries.listByCreator>["page"][number];
export type ComicCardData = PublicationCardData | SeriesCardData;

type CardOptions = { layout?: CollectionLayout; variant?: "default" | "discover" | "creator" };

export const comicGrid = "grid grid-cols-2 items-start gap-x-4 gap-y-8 sm:gap-x-6 md:grid-cols-3 lg:grid-cols-4";
export const seriesGrid = "grid grid-cols-2 items-start gap-x-4 gap-y-8 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-5";
const cardStyle = "group block min-w-0 focus-visible:outline-2 focus-visible:outline-offset-4";
const discoverCardFrame = "h-full overflow-hidden rounded-xl border bg-card";
const discoverCardStyle = cn(discoverCardFrame, "hover:border-primary/45 motion-safe:transition-colors");

function CardContent({ item, layout = "grid", variant, linkToSeries }: CardOptions & { item: ComicCardData; linkToSeries?: boolean }) {
  const { cover, creator, likeCount, description } = item;
  const isSeries = "chapterCount" in item;
  const recentChapter = linkToSeries && !isSeries ? item : null;
  const title = recentChapter?.series?.title ?? item.title;
  const length = isSeries
    ? <CompactCount count={item.chapterCount} format={item.webtoon ? comicEpisodes : comicChapters} />
    : item.webtoon ? "Webtoon" : <CompactCount count={item.pageCount} format={comicPages} />;
  const list = layout === "list";
  const discover = variant === "discover";
  const showGenre = discover || variant === "creator";
  const series = isSeries ? null : item.series;
  const season = !isSeries && item.season ? `S${item.season} · ` : "";
  const chapter = series?.chapter === undefined ? null : `${season}${item.webtoon ? "Ép." : "Ch."} ${series.chapter}`;
  const context = series ? (chapter ? `${series.title} · ${chapter}` : series.title) : showGenre ? item.genre : null;
  const CoverIcon = discover && isSeries ? Layers3 : BookOpen;

  return (
    <div className={cn(
      "flex",
      list ? "items-center gap-4 py-5 sm:gap-7" : "flex-col gap-3 sm:gap-4",
      discover && (list ? "gap-3 px-3 py-3 sm:gap-5 sm:px-4" : "h-full gap-0 sm:gap-0"),
    )}>
      <div className={cn(
        "relative grid shrink-0 place-items-center overflow-hidden rounded-md bg-muted text-muted-foreground ring-1 ring-foreground/5",
        isSeries ? "aspect-[3/4]" : "aspect-[16/10]",
        variant === "creator" && !list && "aspect-[4/5] rounded-xl",
        list && (isSeries ? "w-20 sm:w-24" : "w-24 sm:w-44"),
        !list && !discover && "motion-safe:transition-[translate,box-shadow] motion-safe:duration-200 motion-safe:group-hover:-translate-y-1",
        !list && !discover && !recentChapter && "group-hover:shadow-[4px_4px_0_var(--brand)] group-focus-visible:shadow-[4px_4px_0_var(--brand)]",
        discover && "bg-accent text-accent-foreground",
        discover && !list && "rounded-none border-b ring-0",
      )}>
        {isSeries && item.webtoon && (
          <span className="absolute top-2 left-2 z-10 rounded bg-foreground px-2 py-1 text-[10px] font-bold tracking-wide text-background uppercase">Webtoon</span>
        )}
        {cover
          ? <img src={cover} alt="" className={cn("size-full min-h-0 object-cover object-top", discover && "motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-[1.035]")} loading="lazy" decoding="async" />
          : <CoverIcon className="size-8" aria-hidden="true" />}
        {discover && !list && (
          <span className="absolute right-2 bottom-2 grid size-7 place-items-center rounded-full bg-[#141413]/85 text-white group-hover:bg-brand group-hover:text-brand-foreground group-focus-visible:bg-brand group-focus-visible:text-brand-foreground sm:right-3 sm:bottom-3 sm:size-8" aria-hidden="true">
            <ArrowUpRight className="size-4" />
          </span>
        )}
      </div>
      <div className={cn("min-w-0 flex-1 space-y-1.5", discover && !list && "flex flex-col gap-1.5 space-y-0 p-2.5 sm:p-4")}>
        {!recentChapter && context && <p className="line-clamp-1 text-xs font-semibold wrap-anywhere text-primary">{context}</p>}
        <h3 className="line-clamp-2 text-base leading-tight font-bold tracking-tight wrap-anywhere group-hover:text-primary sm:text-lg">{title}</h3>
        {recentChapter && (
          <p className="text-xs font-semibold text-muted-foreground">
            <ChapterNumberLink chapter={recentChapter} className="relative z-20 hover:text-primary focus-visible:text-primary" />
          </p>
        )}
        {discover && creator && <p className="truncate text-xs leading-5 text-muted-foreground sm:text-[13px]">Par {creator.name}</p>}
        {(list || discover) && description?.trim() && (
          <p className={cn("line-clamp-2 max-w-3xl text-[13px] leading-5 wrap-anywhere text-muted-foreground sm:text-sm", list && "sm:leading-6")}>
            {description}
          </p>
        )}
        <div className={cn(
          "flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs leading-5 text-muted-foreground sm:text-[13px]",
          !list && "justify-between",
          discover && !list && "mt-auto border-t pt-2",
        )}>
          <span className="inline-flex min-w-0 items-center gap-1.5">
            {!showGenre && creator && <><span className="truncate">{creator.name}</span><span aria-hidden="true">·</span></>}
            <span className="shrink-0">{length}</span>
          </span>
          <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums [&_svg]:size-3.5">
            {isSeries && variant === "creator" && <ComicViews count={item.viewCount} />}
            <ComicLikes count={likeCount} />
            {!isSeries && <ComicComments count={item.commentCount} />}
          </span>
        </div>
      </div>
      {list && <ArrowUpRight aria-hidden="true" className="mr-3 hidden size-5 group-hover:text-primary sm:block" />}
    </div>
  );
}

export function PublicationCard({ publication, ...options }: CardOptions & { publication: PublicationCardData }) {
  return (
    <Link
      to="/publications/$publicationId"
      params={{ publicationId: publication._id }}
      className={cn(cardStyle, options.variant === "discover" && discoverCardStyle)}
    >
      <CardContent item={publication} {...options} />
    </Link>
  );
}

export function RecentChapterCard({ chapter, ...options }: CardOptions & { chapter: RecentChapterData }) {
  if (options.variant === "discover") {
    return options.layout === "list" ? <ComicListRow item={chapter} /> : <PublicationPortrait chapter={chapter} />;
  }

  return (
    <div className="group relative isolate min-w-0" title={comicStatsTitle({ likeCount: chapter.likeCount, commentCount: chapter.commentCount })}>
      <ChapterSeriesLink chapter={chapter} className="absolute inset-0 z-10 rounded-xl focus-visible:-outline-offset-2" />
      <CardContent item={chapter} {...options} linkToSeries />
    </div>
  );
}

export function SeriesCard({ series, ...options }: CardOptions & { series: SeriesCardData }) {
  if (options.layout === "list" && options.variant === "creator") return <ComicListRow item={series} creatorPage />;
  return (
    <Link to="/series/$seriesId" params={{ seriesId: series._id }} className={cn(cardStyle, options.variant === "discover" && discoverCardStyle)}>
      <CardContent item={series} {...options} />
    </Link>
  );
}
