import { Link } from "@tanstack/react-router";
import type { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { BookOpen, Heart, Layers3, MessageCircle } from "lucide-react";
import type { ReactNode } from "react";
import { comicChapters, comicPages } from "@/lib/comic/format";
import { cn } from "@/lib/utils";

export type PublicationCardData = FunctionReturnType<typeof api.comicPublications.list>["page"][number];
export type SeriesCardData = FunctionReturnType<typeof api.comicSeries.list>["page"][number];

export const comicGrid = "grid grid-cols-2 items-start gap-3 sm:grid-cols-3 sm:gap-5 xl:grid-cols-4";
const cardStyle = "group flex h-full min-w-0 flex-col overflow-hidden rounded-xl border bg-card text-card-foreground shadow-sm transition hover:border-primary focus-visible:ring-2 focus-visible:ring-ring";

function ComicCover({ image }: { image: string | null }) {
  return (
    <div className="grid aspect-[4/5] place-items-center overflow-hidden border-b bg-muted text-primary">
      {image
        ? <img src={image} alt="" className="size-full object-cover object-top transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none" loading="lazy" decoding="async" />
        : <BookOpen className="size-8" aria-hidden="true" />}
    </div>
  );
}

function CardContent({ title, author, context, children }: { title: string; author?: string; context?: string; children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col gap-1 p-3 sm:p-4">
      {context && <p className="line-clamp-1 text-xs font-semibold text-primary">{context}</p>}
      <h2 className="line-clamp-2 text-sm leading-snug font-extrabold wrap-break-word sm:text-base">{title}</h2>
      {author && <p className="line-clamp-1 text-xs text-muted-foreground">{author}</p>}
      <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-2 text-xs text-muted-foreground">
        {children}
      </div>
    </div>
  );
}

export function PublicationCard({ publication }: { publication: PublicationCardData }) {
  const { _id, cover, title, creator, series, pageCount, likeCount, commentCount } = publication;
  return (
    <Link to="/publications/$publicationId" params={{ publicationId: _id }} className={cardStyle}>
      <ComicCover image={cover} />
      <CardContent title={title} author={creator.name} context={series ? `${series.title} · Ch. ${series.chapter}` : undefined}>
        <span className="inline-flex items-center gap-1"><BookOpen className="size-3.5" aria-hidden="true" />{comicPages(pageCount)}</span>
        <span className="inline-flex items-center gap-1" aria-label={`${likeCount} mentions J’aime`}><Heart className="size-3.5" aria-hidden="true" />{likeCount}</span>
        <span className="inline-flex items-center gap-1" aria-label={`${commentCount} commentaires`}><MessageCircle className="size-3.5" aria-hidden="true" />{commentCount}</span>
      </CardContent>
    </Link>
  );
}

export function SeriesCard({ series }: { series: SeriesCardData }) {
  return (
    <Link to="/series/$seriesId" params={{ seriesId: series._id }} className={cn(cardStyle, "rounded-tl-[1.3rem]")}>
      <ComicCover image={series.cover} />
      <CardContent title={series.title} author={series.creator?.name}>
        <span className="inline-flex items-center gap-1"><Layers3 className="size-3.5" aria-hidden="true" />{comicChapters(series.chapterCount)}</span>
        <span className="inline-flex items-center gap-1" aria-label={`${series.likeCount} mentions J’aime`}><Heart className="size-3.5" aria-hidden="true" />{series.likeCount}</span>
      </CardContent>
    </Link>
  );
}
