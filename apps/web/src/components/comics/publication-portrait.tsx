import { BookOpen, Layers3 } from "lucide-react";
import { cn } from "@/lib/utils";
import { ChapterNumberLink, ChapterSeriesLink } from "./chapter-links";
import type { PublicationCardData } from "./comic-cards";

export const publicationPortraitFrame = "aspect-[5/7] overflow-hidden rounded-xl border border-foreground/10 bg-muted";
export const seriesPortraitFrame = cn(publicationPortraitFrame, "max-sm:aspect-[2/3]");

export function PortraitCover({ cover, series = false }: { cover: string | null; series?: boolean }) {
  const Icon = series ? Layers3 : BookOpen;
  return (
    <div className={cn(series ? seriesPortraitFrame : publicationPortraitFrame, "grid place-items-center text-muted-foreground")}>
      {cover ? (
        <img
          src={cover} alt="" loading="lazy" decoding="async"
          className={cn(
            "size-full min-h-0 min-w-0 object-cover motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-[1.035]",
            series && "object-top",
          )}
        />
      ) : <Icon className="size-8" aria-hidden="true" />}
    </div>
  );
}

export function PublicationPortrait({ chapter }: { chapter: PublicationCardData }) {
  const { cover, title, series } = chapter;
  return (
    <div className="min-w-0 text-center">
      <ChapterSeriesLink chapter={chapter} className="group block rounded-xl">
        <PortraitCover cover={cover} />
        <h3 className="mx-1 mt-2 line-clamp-2 text-sm leading-tight font-medium text-balance wrap-anywhere group-hover:text-primary sm:text-[15px]">
          {series?.title ?? title}
        </h3>
      </ChapterSeriesLink>
      <p className="mx-1 mt-0.5 flex items-baseline justify-center gap-1 text-xs leading-5 text-muted-foreground">
        <ChapterNumberLink chapter={chapter} className="shrink-0 hover:text-primary focus-visible:text-primary" />
      </p>
    </div>
  );
}
