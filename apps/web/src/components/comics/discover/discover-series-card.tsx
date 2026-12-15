import { Link } from "@tanstack/react-router";
import type { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { BookOpen, Eye, Heart } from "lucide-react";
import { comicChapters, comicNumber, formatComicViews } from "@/lib/comic/format";
import { cn } from "@/lib/utils";
import type { CollectionLayout } from "../layout-toggle";
import { PortraitCover } from "../publication-portrait";

type DiscoverSeries = FunctionReturnType<typeof api.comicSeries.list>["page"][number];

export function DiscoverSeriesCard({ series, layout }: { series: DiscoverSeries; layout: CollectionLayout }) {
  const { _id, cover, title, viewCount, likeCount, chapterCount } = series;
  const list = layout === "list";
  const views = viewCount === undefined ? "Vues indisponibles" : formatComicViews(viewCount);
  const likes = `${comicNumber.format(likeCount)} mention${likeCount > 1 ? "s" : ""} J’aime`;
  const chapters = comicChapters(chapterCount);

  return (
    <Link
      to="/series/$seriesId" params={{ seriesId: _id }}
      className={cn(
        "group block min-w-0 rounded-xl focus-visible:outline-offset-4",
        list ? "grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-4 sm:grid-cols-[8rem_minmax(0,1fr)] sm:gap-6" : "text-center",
      )}
    >
      <PortraitCover cover={cover} series />
      <div className={cn("@container min-w-0", !list && "mt-2.5")}>
        <h3 className="line-clamp-2 text-[15px] leading-tight font-semibold tracking-tight text-balance wrap-anywhere group-hover:text-primary sm:text-lg">
          {title}
        </h3>
        <p className={cn(
          "mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-5 text-muted-foreground tabular-nums @min-[13rem]:gap-x-4 @min-[13rem]:text-[13px]",
          !list && "justify-center",
        )}>
          <span className="sr-only">{views}, {likes}, {chapters}</span>
          <span aria-hidden="true" title={views} className="inline-flex items-center gap-1">
            <Eye className="size-4" /> {viewCount === undefined ? "–" : comicNumber.format(viewCount)}
          </span>
          <span aria-hidden="true" title={likes} className="inline-flex items-center gap-1">
            <Heart className="size-3.5" /> {comicNumber.format(likeCount)}
          </span>
          <span aria-hidden="true" title={chapters} className="inline-flex items-center gap-1">
            <BookOpen className="size-3.5" />
            <span className="@min-[13rem]:hidden">{chapterCount}</span>
            <span className="hidden @min-[13rem]:inline">{chapters}</span>
          </span>
        </p>
      </div>
    </Link>
  );
}
