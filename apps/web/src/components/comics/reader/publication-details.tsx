import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, BookOpen, Eye } from "lucide-react";
import { CompactCount } from "@/components/compact-count";
import { comicPages, formatComicDate, formatComicViews } from "@/lib/comic/format";
import type { Publication } from "@/lib/comic/reader";
import { cn } from "@/lib/utils";
import { FollowCreator, PublicationLike } from "../community-actions";
import { PublicationComments } from "../publication-comments";

function ChapterLinks({ previousChapter, nextChapter, webtoon }: Publication) {
  if (!previousChapter && !nextChapter) return null;
  return (
    <nav aria-label={webtoon ? "Épisodes de la série" : "Chapitres de la série"} className="grid gap-3 sm:grid-cols-2">
      {[previousChapter, nextChapter].map((chapter, i) => chapter && (
        <Link
          key={chapter._id} to="/publications/$publicationId" params={{ publicationId: chapter._id }}
          className={cn(
            "flex items-center gap-3 rounded-lg border bg-card px-4 py-3 hover:border-primary",
            i === 1 && "justify-end text-right sm:col-start-2",
          )}
        >
          {i === 0 && <ArrowLeft aria-hidden="true" className="size-5 shrink-0 text-primary" />}
          <span className="min-w-0 wrap-anywhere">
            <span className="block text-xs text-muted-foreground">{webtoon ? "Épisode" : "Chapitre"} {i === 0 ? "précédent" : "suivant"}</span>
            <strong>{chapter.title}</strong>
          </span>
          {i === 1 && <ArrowRight aria-hidden="true" className="size-5 shrink-0 text-primary" />}
        </Link>
      ))}
    </nav>
  );
}

export function PublicationDetails({ publication }: { publication: Publication }) {
  const { _id, title, series, creator, genre, publishedAt, description, viewer } = publication;
  return (
    <div id="publication" className="mx-auto max-w-[57rem] space-y-6 px-5 py-8 sm:space-y-8 sm:px-8 sm:py-12">
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div className="min-w-0 space-y-2.5">
          {series && (
            <Link to="/series/$seriesId" params={{ seriesId: series._id }} className="inline-flex max-w-full items-center gap-2 text-sm font-bold wrap-anywhere text-primary hover:underline">
              <BookOpen className="size-4 shrink-0" aria-hidden="true" /> {series.title} · {publication.webtoon ? "Épisode" : "Chapitre"} {series.chapter ?? 1}
            </Link>
          )}
          <h2 className="comic-type print-title text-4xl wrap-anywhere sm:text-5xl">{title}</h2>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            <span className="wrap-anywhere">Par <Link to="/createurs/$creatorId" params={{ creatorId: creator._id }} className="font-bold text-foreground hover:underline">{creator.name}</Link></span>
            {genre && <span>{genre}</span>}
            <time dateTime={new Date(publishedAt).toISOString()}>{formatComicDate(publishedAt)}</time>
            <span>{publication.webtoon ? "Webtoon" : <CompactCount count={publication.pageCount} format={comicPages} />}</span>
            <span className="inline-flex items-center gap-1"><Eye className="size-4" aria-hidden="true" /><CompactCount count={publication.viewCount} format={formatComicViews} /></span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PublicationLike publicationId={_id} liked={!!viewer?.liked} count={publication.likeCount} />
          <FollowCreator creatorId={creator._id} viewer={viewer} />
        </div>
      </div>
      {description && <p className="max-w-prose leading-7 wrap-anywhere whitespace-pre-wrap">{description}</p>}
      <ChapterLinks {...publication} />
      <PublicationComments publicationId={_id} count={publication.commentCount} />
    </div>
  );
}
