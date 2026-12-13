import { Link } from "@tanstack/react-router";
import type { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { ArrowUpRight, BookOpen, Heart, MessageCircle } from "lucide-react";
import { comicChapters, comicPages } from "@/lib/comic/format";
import { cn } from "@/lib/utils";
import type { CollectionLayout } from "./layout-toggle";

type PublicationCardData = FunctionReturnType<typeof api.comicPublications.list>["page"][number];
type SeriesCardData = FunctionReturnType<typeof api.comicSeries.list>["page"][number];

export const comicGrid = "grid grid-cols-2 items-start gap-x-4 gap-y-8 sm:gap-x-6 md:grid-cols-3 lg:grid-cols-4";
export const seriesGrid = "grid grid-cols-2 items-start gap-x-4 gap-y-8 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-5";
const cardStyle = "group block min-w-0 focus-visible:outline-2 focus-visible:outline-offset-4";

function CardContent({ item, layout }: { item: PublicationCardData | SeriesCardData; layout: CollectionLayout }) {
  const { cover, title, creator, likeCount, description } = item;
  const isSeries = "chapterCount" in item;
  const length = isSeries ? comicChapters(item.chapterCount) : comicPages(item.pageCount);
  const list = layout === "list";
  return (
    <div className={cn("flex", list ? "items-center gap-4 py-5 sm:gap-7" : "flex-col gap-3 sm:gap-4")}>
      <div className={cn(
        "grid shrink-0 place-items-center overflow-hidden rounded-md bg-muted text-muted-foreground ring-1 ring-foreground/5",
        isSeries ? "aspect-[3/4]" : "aspect-[16/10]",
        list && (isSeries ? "w-20 sm:w-24" : "w-24 sm:w-44"),
        !list && "group-hover:shadow-[4px_4px_0_var(--brand)] group-focus-visible:shadow-[4px_4px_0_var(--brand)] motion-safe:transition-[translate,box-shadow] motion-safe:duration-200 motion-safe:group-hover:-translate-y-1",
      )}>
        {cover
          ? <img src={cover} alt="" className="size-full min-h-0 object-cover object-top" loading="lazy" decoding="async" />
          : <BookOpen className="size-8" aria-hidden="true" />}
      </div>
      <div className="min-w-0 flex-1 space-y-1.5">
        {!isSeries && item.series && (
          <p className="line-clamp-1 text-xs font-semibold text-primary">{item.series.title} · Ch. {item.series.chapter}</p>
        )}
        <h3 className="line-clamp-2 text-base leading-tight font-bold tracking-tight wrap-anywhere group-hover:text-primary sm:text-lg">{title}</h3>
        {list && description && <p className="line-clamp-2 max-w-3xl text-[13px] leading-5 wrap-anywhere text-muted-foreground sm:text-sm sm:leading-6">{description}</p>}
        <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs leading-5 text-muted-foreground sm:text-[13px]", !list && "justify-between")}>
          <span className="inline-flex min-w-0 items-center gap-1.5">
            {creator && <><span className="truncate">{creator.name}</span><span aria-hidden="true">·</span></>}
            <span className="shrink-0">{length}</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="inline-flex items-center gap-1" aria-label={`${likeCount} mention${likeCount === 1 ? "" : "s"} J’aime`}>
              <Heart className="size-3.5" aria-hidden="true" />{likeCount}
            </span>
            {!isSeries && (
              <span className="inline-flex items-center gap-1" aria-label={`${item.commentCount} commentaire${item.commentCount === 1 ? "" : "s"}`}>
                <MessageCircle className="size-3.5" aria-hidden="true" />{item.commentCount}
              </span>
            )}
          </span>
        </div>
      </div>
      {list && <ArrowUpRight aria-hidden="true" className="mr-3 hidden size-5 group-hover:text-primary sm:block" />}
    </div>
  );
}

export function PublicationCard({ publication, layout = "grid" }: { publication: PublicationCardData; layout?: CollectionLayout }) {
  return (
    <Link to="/publications/$publicationId" params={{ publicationId: publication._id }} className={cardStyle}>
      <CardContent item={publication} layout={layout} />
    </Link>
  );
}

export function SeriesCard({ series, layout = "grid" }: { series: SeriesCardData; layout?: CollectionLayout }) {
  return (
    <Link to="/series/$seriesId" params={{ seriesId: series._id }} className={cardStyle}>
      <CardContent item={series} layout={layout} />
    </Link>
  );
}
