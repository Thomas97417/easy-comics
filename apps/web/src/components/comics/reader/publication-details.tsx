import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, BookOpen, Eye, Info } from "lucide-react";
import { CompactCount } from "@/components/compact-count";
import { Dialog, DialogTrigger } from "@/components/ui/dialog";
import { comicPages, formatComicDate, formatComicViews } from "@/lib/comic/format";
import type { Publication } from "@/lib/comic/reader";
import { cn } from "@/lib/utils";
import { ComicDialogContent } from "../comic-dialog";
import { FollowCreator, PublicationLike } from "../community-actions";
import { PublicationComments } from "../publication-comments";

function ChapterLinks({ previousChapter, nextChapter }: Publication) {
  if (!previousChapter && !nextChapter) return null;
  return (
    <nav aria-label="Chapitres de la série" className="grid gap-3 sm:grid-cols-2">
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
            <span className="block text-xs text-muted-foreground">Chapitre {i === 0 ? "précédent" : "suivant"}</span>
            <strong>{chapter.title}</strong>
          </span>
          {i === 1 && <ArrowRight aria-hidden="true" className="size-5 shrink-0 text-primary" />}
        </Link>
      ))}
    </nav>
  );
}

function PublicationInfo({ publication }: { publication: Publication }) {
  const { _id, title, series, creator, genre, publishedAt, description, viewer, webtoon } = publication;
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div className="min-w-0 space-y-2.5">
          {webtoon && series && (
            <Link to="/series/$seriesId" params={{ seriesId: series._id }} className="inline-flex max-w-full items-center gap-2 text-sm font-bold wrap-anywhere text-primary hover:underline">
              <BookOpen className="size-4 shrink-0" aria-hidden="true" /> {series.title} · Chapitre {series.chapter ?? 1}
            </Link>
          )}
          {webtoon && <h2 className="comic-type print-title text-4xl wrap-anywhere sm:text-5xl">{title}</h2>}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            <span className="wrap-anywhere">Par <Link to="/createurs/$creatorId" params={{ creatorId: creator._id }} className="font-bold text-foreground hover:underline">{creator.name}</Link></span>
            {genre && <span>{genre}</span>}
            <time dateTime={new Date(publishedAt).toISOString()}>{formatComicDate(publishedAt)}</time>
            <span>{webtoon ? "Webtoon" : <CompactCount count={publication.pageCount} format={comicPages} />}</span>
            <span className="inline-flex items-center gap-1"><Eye className="size-4" aria-hidden="true" /><CompactCount count={publication.viewCount} format={formatComicViews} /></span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PublicationLike publicationId={_id} liked={!!viewer?.liked} count={publication.likeCount} />
          <FollowCreator creatorId={creator._id} viewer={viewer} />
        </div>
      </div>
      {description && <p className="max-w-prose leading-7 wrap-anywhere whitespace-pre-wrap">{description}</p>}
    </>
  );
}

function ChapterInfoDialog({ publication }: { publication: Publication }) {
  const { series, title } = publication;
  return (
    <Dialog>
      <DialogTrigger aria-label="À propos du chapitre" title="À propos du chapitre"
        className="inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 rounded-md px-2 text-[13px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground">
        <Info aria-hidden="true" className="size-4" />
        <span className="hidden min-[380px]:inline">À propos<span className="hidden min-[460px]:inline"> du chapitre</span></span>
      </DialogTrigger>
      <ComicDialogContent title={title} description={series ? `${series.title} · Chapitre ${series.chapter ?? 1}` : undefined}
        className="wrap-anywhere">
        <div className="space-y-5 p-5 text-sm sm:p-6">
          <PublicationInfo publication={publication} />
        </div>
      </ComicDialogContent>
    </Dialog>
  );
}

export function PublicationDetails({ publication }: { publication: Publication }) {
  const { _id, commentCount, webtoon } = publication;
  return (
    <div id="publication" className={cn("mx-auto", webtoon
      ? "max-w-[57rem] space-y-6 px-5 py-8 sm:space-y-8 sm:px-8 sm:py-12"
      : "max-w-[34rem] px-4 pb-8 sm:px-7")}>
      {webtoon && <>
        <PublicationInfo publication={publication} />
        <ChapterLinks {...publication} />
      </>}
      <PublicationComments publicationId={_id} count={commentCount}
        action={!webtoon && <ChapterInfoDialog publication={publication} />} />
    </div>
  );
}
