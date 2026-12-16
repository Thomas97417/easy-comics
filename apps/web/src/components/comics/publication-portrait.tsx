import { BookOpen, Layers3 } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { ChapterNumberLink, ChapterSeriesLink } from "./chapter-links";
import type { RecentChapterData } from "./comic-cards";
import { ComicViews } from "./comic-stats";

export const publicationPortraitFrame = "aspect-[5/7] overflow-hidden rounded-xl border border-foreground/10 bg-muted";
export const seriesPortraitFrame = cn(publicationPortraitFrame, "max-sm:aspect-[2/3]");
export const portraitImage = "size-full min-h-0 min-w-0 object-cover motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-[1.035]";

export function PortraitCover({ cover, webtoon, series = false, wide = false, className }: {
  cover: string | null;
  webtoon?: boolean;
  series?: boolean;
  wide?: boolean;
  className?: string;
}) {
  const Icon = series ? Layers3 : BookOpen;
  const seriesPortrait = series && !wide;
  return (
    <div className={cn(
      seriesPortrait ? seriesPortraitFrame : publicationPortraitFrame,
      wide && "aspect-[4/5] sm:aspect-[16/10]",
      "relative grid place-items-center text-muted-foreground", className,
    )}>
      {webtoon && <span className="absolute top-2 left-2 z-10 rounded bg-foreground px-2 py-1 text-[10px] font-bold tracking-wide text-background uppercase">Webtoon</span>}
      {cover ? (
        <img
          src={cover} alt="" loading="lazy" decoding="async"
          className={cn(portraitImage, seriesPortrait && "object-top")}
        />
      ) : <Icon className="size-8" aria-hidden="true" />}
    </div>
  );
}

export function PortraitCaption({ title, list, children }: { title: string; list: boolean; children: ReactNode }) {
  return (
    <div className={cn("@container min-w-0", !list && "mt-2.5")}>
      <h3 className="line-clamp-2 text-[15px] leading-tight font-semibold tracking-tight text-balance wrap-anywhere group-hover:text-primary sm:text-lg">
        {title}
      </h3>
      <p className={cn(
        "mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-5 text-muted-foreground tabular-nums",
        "@max-[12rem]:gap-x-2 @max-[12rem]:text-[11px] @min-[13rem]:gap-x-4 @min-[13rem]:text-[13px]",
        !list && "justify-center",
      )}>
        {children}
      </p>
    </div>
  );
}

export function PublicationPortrait({ chapter }: { chapter: RecentChapterData }) {
  const { cover, title, series } = chapter;
  return (
    <div className="min-w-0 text-center">
      <ChapterSeriesLink chapter={chapter} className="group block rounded-xl">
        <PortraitCover cover={cover} webtoon={chapter.webtoon} />
        <h3 className="mx-1 mt-2 line-clamp-2 text-sm leading-tight font-medium text-balance wrap-anywhere group-hover:text-primary sm:text-[15px]">
          {series?.title ?? title}
        </h3>
      </ChapterSeriesLink>
      <p className="mt-0.5 flex flex-wrap items-center justify-center gap-x-3 text-xs leading-5 text-muted-foreground tabular-nums">
        <ChapterNumberLink chapter={chapter} className="shrink-0 hover:text-primary focus-visible:text-primary" />
        <ComicViews count={chapter.viewCount} />
      </p>
    </div>
  );
}
