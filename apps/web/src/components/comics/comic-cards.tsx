import { Link } from "@tanstack/react-router";
import type { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { BookOpen, Heart, MessageCircle } from "lucide-react";
import { comicChapters, comicPages } from "@/lib/comic/format";
import { cn } from "@/lib/utils";

type PublicationCardData = FunctionReturnType<typeof api.comicPublications.list>["page"][number];
type SeriesCardData = FunctionReturnType<typeof api.comicSeries.list>["page"][number];

export const comicGrid = "grid grid-cols-2 items-start gap-x-4 gap-y-7 sm:gap-x-6 md:grid-cols-3 lg:grid-cols-4";
export const seriesGrid = "grid grid-cols-2 items-start gap-x-4 gap-y-7 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-5";
const cardStyle = "group flex min-w-0 flex-col rounded-md focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-ring";

function ComicCover({ image, portrait = false }: { image: string | null; portrait?: boolean }) {
  return (
    <div className={cn(
      "grid place-items-center overflow-hidden rounded-lg border-[2.5px] border-(--site-ink) bg-muted text-foreground shadow-[3px_4px_var(--site-shadow)] motion-safe:transition-transform motion-safe:group-hover:-translate-y-1",
      portrait ? "aspect-[3/4]" : "aspect-[16/10]",
    )}>
      {image
        ? <img src={image} alt="" className="size-full min-h-0 object-cover object-top" loading="lazy" decoding="async" />
        : <BookOpen className="size-8" aria-hidden="true" />}
    </div>
  );
}

type CardDetails = {
  title: string;
  context?: string;
  author?: string;
  length: string;
  likes: number;
  comments?: number;
};

function CardContent({ title, context, author, length, likes, comments }: CardDetails) {
  return (
    <div className="mt-3.5 space-y-1 sm:mt-4">
      {context && <p className="line-clamp-1 text-xs font-bold text-primary">{context}</p>}
      <h3 className="line-clamp-2 text-base leading-tight font-extrabold tracking-tight wrap-break-word group-hover:text-primary sm:text-lg">{title}</h3>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs leading-5 font-medium text-muted-foreground sm:text-[13px]">
        <span className="inline-flex min-w-0 items-center gap-1.5">
          {author && <><span className="truncate">{author}</span><span aria-hidden="true">·</span></>}
          <span className="shrink-0">{length}</span>
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="inline-flex items-center gap-1" aria-label={`${likes} mention${likes === 1 ? "" : "s"} J’aime`}><Heart className="size-3.5" aria-hidden="true" />{likes}</span>
          {comments !== undefined && (
            <span className="inline-flex items-center gap-1" aria-label={`${comments} commentaire${comments === 1 ? "" : "s"}`}><MessageCircle className="size-3.5" aria-hidden="true" />{comments}</span>
          )}
        </span>
      </div>
    </div>
  );
}

export function PublicationCard({ publication }: { publication: PublicationCardData }) {
  const { _id, cover, title, series, pageCount } = publication;
  return (
    <Link to="/publications/$publicationId" params={{ publicationId: _id }} className={cardStyle}>
      <ComicCover image={cover} />
      <CardContent
        title={title} context={series ? `${series.title} · Ch. ${series.chapter}` : undefined}
        author={publication.creator.name} length={comicPages(pageCount)}
        likes={publication.likeCount} comments={publication.commentCount}
      />
    </Link>
  );
}

export function SeriesCard({ series }: { series: SeriesCardData }) {
  return (
    <Link to="/series/$seriesId" params={{ seriesId: series._id }} className={cardStyle}>
      <ComicCover image={series.cover} portrait />
      <CardContent
        title={series.title} author={series.creator?.name}
        length={comicChapters(series.chapterCount)} likes={series.likeCount}
      />
    </Link>
  );
}
