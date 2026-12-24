import { Link } from "@tanstack/react-router";
import type { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { ArrowUpRight, BookOpen, Eye } from "lucide-react";
import { useState } from "react";
import { CompactCount } from "@/components/compact-count";
import { Button } from "@/components/ui/button";
import { comicChapters, comicPages, formatComicDate, formatComicViews } from "@/lib/comic/format";
import { tagSlug } from "@/lib/comic/tag-directory";
import { cn } from "@/lib/utils";
import type { PublicationCardData } from "../comic-cards";
import { comicHeadline, comicWidth } from "../comic-layout";
import { FollowCreator, SeriesLike } from "../community-actions";
import { SeriesReadLink } from "../reader/series-read-link";
import { SeriesArt } from "./series-art";
import { SeriesAlert } from "./series-alert";

type Series = NonNullable<FunctionReturnType<typeof api.comicSeries.get>>;
type Props = { series: Series; chapters: PublicationCardData[]; hasMore: boolean };

const seriesAction = cn(
  "h-12 -skew-x-[9deg] gap-2.5 rounded-md px-5 transition-colors [&>svg]:size-[19px]",
  "focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-background",
  "motion-safe:active:translate-y-0.5 motion-reduce:transition-none",
  "@max-[35rem]:min-w-max @max-[35rem]:flex-1 @max-[35rem]:gap-2 @max-[35rem]:px-3 @max-[35rem]:[&>svg]:size-4",
);

function SeriesDetails({ series }: { series: Series }) {
  const { creator, genre, tags, chapterCount, viewCount, lastPublishedAt } = series;
  const [expanded, setExpanded] = useState(false);
  const previewSize = 5;
  return (
    <>
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
        {creator && (
          <span className="inline-flex min-w-0 items-center gap-2">
            <span className="min-w-0 wrap-anywhere">
              Par <Link
                to="/createurs/$creatorId" params={{ creatorId: creator._id }}
                className="font-bold text-foreground hover:text-primary hover:underline"
              >
                {creator.name}<ArrowUpRight aria-hidden="true" className="ml-0.5 inline size-3.5 align-text-top" />
              </Link>
            </span>
            <FollowCreator
              creatorId={creator._id} viewer={series.viewer}
              className="h-8 gap-1.5 border-transparent bg-transparent px-2 text-xs text-primary hover:bg-accent hover:text-accent-foreground dark:border-transparent aria-pressed:text-foreground"
            />
          </span>
        )}
        {(series.webtoon || series.releaseInfo) && (
          <span className="wrap-anywhere">
            {series.webtoon && "Webtoon · "}{series.releaseInfo?.status ?? "En cours"}
            {series.releaseInfo?.frequency && ` · ${series.releaseInfo.frequency}`}
          </span>
        )}
        {lastPublishedAt !== undefined && (
          <time dateTime={new Date(lastPublishedAt).toISOString()}>
            {chapterCount === 1 ? "Publié" : "Dernière parution"} le {formatComicDate(lastPublishedAt)}
          </time>
        )}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium tabular-nums max-[380px]:gap-x-2 sm:text-[13px]">
        {tags?.length ? (
          <div className="flex flex-wrap gap-1.5">
            {(expanded ? tags : tags.slice(0, previewSize)).map((tag) => (
              <Link
                key={tag} to="/tags/$slug" params={{ slug: tagSlug(tag) }} preload={false}
                className="rounded-md border bg-card px-2.5 py-1.5 text-xs font-semibold hover:border-primary hover:text-primary focus-visible:ring-2 focus-visible:ring-primary"
              >
                {tag}
              </Link>
            ))}
            {tags.length > previewSize && (
              <Button type="button" variant="link" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
                {expanded ? "Réduire" : `+ ${tags.length - previewSize} ${tags.length === previewSize + 1 ? "tag" : "tags"}`}
              </Button>
            )}
          </div>
        ) : genre && <span className="rounded-md border bg-card px-2.5 py-1 text-xs font-semibold wrap-anywhere">{genre}</span>}
        {series.publicPageCount !== undefined && <span>{comicPages(series.publicPageCount)}</span>}
        <span className="inline-flex items-center gap-1.5">
          <BookOpen className="size-4 text-muted-foreground" aria-hidden="true" /><CompactCount count={chapterCount} format={comicChapters} />
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Eye className="size-4 text-muted-foreground" aria-hidden="true" /><CompactCount count={viewCount} format={formatComicViews} />
        </span>
      </div>
    </>
  );
}

export function SeriesHeader({ series, chapters, hasMore }: Props) {
  const { title, viewer, description } = series;
  const cover = series.cover ?? chapters.find((chapter) => chapter.cover)?.cover;
  return (
    <header className="print-panel overflow-hidden border-b">
      <div className={cn(
        comicWidth, "grid items-center gap-8 py-8 sm:py-12 lg:gap-16",
        cover && "md:grid-cols-2",
      )}>
        <div className="min-w-0">
          <h1 className={cn(
            comicHeadline, "text-balance wrap-anywhere",
            title.length > 35 ? "text-[clamp(2rem,4vw,3.75rem)]" : "text-[clamp(2.75rem,5.6vw,5rem)]",
          )}>
            {title}{!/[.!?…]$/u.test(title) && <span aria-hidden="true" className="text-brand">.</span>}
          </h1>
          <SeriesDetails series={series} />
          {description?.trim() && (
            <p className="mt-4 max-w-2xl text-sm leading-6 wrap-anywhere whitespace-pre-wrap sm:text-base">{description}</p>
          )}
          <div className="@container mt-6">
            <div className="flex flex-wrap items-center gap-3 px-1">
              <SeriesReadLink series={series} chapters={chapters} hasMore={hasMore} className={seriesAction} />
              <div className="flex items-center gap-2 @max-[35rem]:flex-1">
                <SeriesLike
                  seriesId={series._id} liked={!!viewer?.liked} count={series.likeCount}
                  className={cn(
                    seriesAction, "border-input bg-card text-foreground hover:border-primary hover:bg-muted dark:hover:border-primary",
                    "aria-pressed:[&>svg]:text-brand",
                  )}
                />
                {viewer?.liked && !viewer.own && <SeriesAlert seriesId={series._id} className="size-12 -skew-x-[9deg] [&>svg]:skew-x-[9deg]" />}
              </div>
            </div>
          </div>
        </div>
        {cover && <SeriesArt key={cover} cover={cover} title={title} chapters={chapters} />}
      </div>
    </header>
  );
}
