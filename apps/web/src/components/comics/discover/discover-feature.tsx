import { Link } from "@tanstack/react-router";
import { ArrowRight, BookOpen, Layers3 } from "lucide-react";
import type { ReactNode } from "react";
import { CompactCount } from "@/components/compact-count";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { comicEpisodes, comicChapters, comicPages } from "@/lib/comic/format";
import { cn } from "@/lib/utils";
import { ChapterNumberLink, ChapterSeriesLink } from "../chapter-links";
import type { ComicCardData } from "../comic-cards";
import { ComicEmpty } from "../comic-layout";
import { DiscoverFeatureCover, DiscoverFeatureCoverLoading } from "./discover-feature-cover";

export const featureFrame = "overflow-hidden rounded-xl border bg-card";
const featureLayout = "grid min-w-0 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]";
const featureCopy = "flex min-w-0 flex-col items-start justify-center p-5 sm:p-7 lg:p-9";
const featureAction = cn(buttonVariants({ variant: "brand" }), "h-11 gap-2 rounded-md px-4 text-sm font-bold");
const placeholder = "rounded-sm bg-foreground/8 motion-reduce:animate-none";

export function DiscoverFeatureEmpty({ series }: { series: boolean }) {
  return (
    <ComicEmpty
      icon={series ? Layers3 : BookOpen}
      title={series ? "Aucune série pour le moment" : "Aucun chapitre pour le moment"}
      detail={series ? "Les séries apparaissent ici dès la publication de leur premier chapitre." : "Retrouvez ici les prochains chapitres publiés par la communauté."}
      action={(
        <Link to="/decouvrir" search={{ vue: series ? undefined : "series" }} className={featureAction}>
          {series ? "Voir les derniers chapitres" : "Voir les séries"} <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      )}
    />
  );
}

export function DiscoverFeature({ items, activeItem, children }: {
  items: ComicCardData[];
  activeItem: ComicCardData;
  children: ReactNode;
}) {
  return (
    <div className={featureLayout}>
      <div className="grid min-w-0 grid-cols-1">
        {items.map((slide) => (
          <div
            key={slide._id}
            inert={slide !== activeItem}
            data-active={slide === activeItem ? "" : undefined}
            className="discover-feature-slide grid min-w-0 inert:invisible"
          >
            <DiscoverFeatureCover key={slide.cover} item={slide} active={slide === activeItem} />
          </div>
        ))}
        {children}
      </div>
      <div className="grid min-w-0 grid-cols-1">
        {items.map((slide, position) => (
          <div
            key={slide._id}
            role="group"
            aria-roledescription={items.length > 1 ? "diapositive" : undefined}
            aria-label={items.length > 1 ? `${position + 1} sur ${items.length}` : undefined}
            aria-hidden={slide !== activeItem}
            inert={slide !== activeItem}
            data-active={slide === activeItem ? "" : undefined}
            className={cn(featureCopy, "discover-feature-slide inert:invisible")}
          >
            <DiscoverFeatureDetails item={slide} />
          </div>
        ))}
      </div>
    </div>
  );
}

function DiscoverFeatureDetails({ item }: { item: ComicCardData }) {
  const isSeries = "chapterCount" in item;
  const length = isSeries
    ? <CompactCount count={item.chapterCount} format={item.webtoon ? comicEpisodes : comicChapters} />
    : item.webtoon ? "Webtoon" : <CompactCount count={item.pageCount} format={comicPages} />;
  const chapterSeries = isSeries ? null : item.series;
  const title = (
    <h2 className="comic-type line-clamp-2 text-[clamp(2rem,4.2vw,3.75rem)] wrap-anywhere">
      {item.title}
    </h2>
  );

  return (
    <>
      {isSeries && (
        <p className="mb-2.5 flex items-center gap-2 font-mono text-xs font-bold tracking-widest text-primary uppercase">
          <span className="h-0.5 w-4 bg-brand" aria-hidden="true" /> Série à la une
        </p>
      )}
      {isSeries ? title : (
        <ChapterSeriesLink chapter={item} className="max-w-full rounded-sm hover:text-primary">{title}</ChapterSeriesLink>
      )}
      {!isSeries && (
        <p className="mt-2 flex max-w-full items-baseline gap-1.5 text-sm font-semibold text-muted-foreground">
          <ChapterNumberLink chapter={item} className="shrink-0 text-primary" />
          {chapterSeries && chapterSeries.title !== item.title && <span className="truncate">· {chapterSeries.title}</span>}
        </p>
      )}
      <p className="mt-3 flex max-w-full flex-wrap items-baseline gap-x-2 gap-y-1 text-sm font-medium wrap-anywhere text-muted-foreground">
        {item.creator && (
          <span>
            Par <Link
              to="/createurs/$creatorId" params={{ creatorId: item.creator._id }}
              className="font-bold text-foreground hover:text-primary hover:underline"
            >
              {item.creator.name}
            </Link>
          </span>
        )}
        <span className={cn(item.creator && "before:mr-2 before:content-['·']")}>{length}</span>
        {item.genre && <span className="before:mr-2 before:content-['·']">{item.genre}</span>}
      </p>
      {item.description?.trim() && (
        <p className="mt-3 line-clamp-3 max-w-lg text-sm leading-6 wrap-anywhere text-muted-foreground sm:text-base">
          {item.description}
        </p>
      )}
      {isSeries ? (
        <Link to="/series/$seriesId" params={{ seriesId: item._id }} className={cn(featureAction, "mt-5")}>
          Explorer la série <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      ) : (
        <Link to="/publications/$publicationId" params={{ publicationId: item._id }} className={cn(featureAction, "mt-5")}>
          Lire {item.webtoon ? "l’épisode" : "le chapitre"} <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      )}
    </>
  );
}

export function DiscoverFeatureLoading({ series }: { series: boolean }) {
  return (
    <div role="status" className={cn(featureFrame, featureLayout)}>
      <span className="sr-only">{series ? "Chargement des séries…" : "Chargement des chapitres…"}</span>
      <DiscoverFeatureCoverLoading />
      <div aria-hidden="true" className={featureCopy}>
        {series && <Skeleton className={cn(placeholder, "mb-2.5 h-4 w-28")} />}
        <Skeleton className={cn(placeholder, "h-9 w-full max-w-[26rem] md:h-14")} />
        {!series && <Skeleton className={cn(placeholder, "mt-2 h-5 w-24")} />}
        <Skeleton className={cn(placeholder, "mt-3 h-5 w-3/4 max-w-64")} />
        <Skeleton className={cn(placeholder, "mt-5 h-11 w-36 rounded-md")} />
      </div>
    </div>
  );
}
