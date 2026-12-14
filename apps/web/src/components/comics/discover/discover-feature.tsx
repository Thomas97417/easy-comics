import { Link } from "@tanstack/react-router";
import { ArrowRight, BookOpen, Layers3, Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { comicChapters, comicPages } from "@/lib/comic/format";
import { cn } from "@/lib/utils";
import { ChapterNumberLink, ChapterSeriesLink } from "../chapter-links";
import type { ComicCardData, PublicationCardData } from "../comic-cards";
import "./discover-feature.css";

const featureTitle = "comic-type text-[clamp(2rem,4.7vw,4.25rem)] wrap-anywhere";
const featureAction = cn(buttonVariants({ variant: "brand" }), "mt-5 h-11 gap-2 rounded-md px-4 text-sm font-bold sm:mt-6");

function FeaturePanel({ children, cover, series, chapter, illustrated = false }: {
  children: ReactNode;
  cover?: string | null;
  series: boolean;
  chapter?: PublicationCardData;
  illustrated?: boolean;
}) {
  const image = illustrated ? (series ? "/comic/envol.webp" : "/comic/toits-nuit.webp") : cover;
  const Icon = series ? Layers3 : BookOpen;
  const artwork = image
    ? <img src={image} alt="" decoding="async" className="size-full min-h-0 min-w-0 object-cover object-[center_30%]" />
    : <Icon className="size-12" aria-hidden="true" />;
  const artClass = cn(
    "discover-feature-art -order-1 grid aspect-[2/1] place-items-center text-brand-foreground md:order-0 md:aspect-auto md:min-h-80 lg:min-h-88",
    series && "aspect-video",
    !series && image && "discover-feature-art--panorama",
  );

  return (
    <div className="grid overflow-hidden rounded-xl border border-primary/20 bg-accent md:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
      <div className="flex min-w-0 flex-col items-start justify-center p-5 sm:p-8 lg:py-9 lg:pl-10">
        {children}
      </div>
      {chapter ? (
        <ChapterSeriesLink chapter={chapter} className={cn(artClass, "focus-visible:-outline-offset-4")}>
          {artwork}
        </ChapterSeriesLink>
      ) : (
        <div aria-hidden="true" className={artClass}>
          {series ? <div className="discover-feature-book grid place-items-center overflow-hidden">{artwork}</div> : artwork}
        </div>
      )}
    </div>
  );
}

export function DiscoverFeature({ item, series }: { item: ComicCardData | undefined; series: boolean }) {
  if (!item) {
    return (
      <FeaturePanel series={series} illustrated>
        <h2 className={featureTitle}>{series ? "Aucune série pour le moment" : "Aucun chapitre pour le moment"}</h2>
        <p className="mt-3 max-w-lg text-sm leading-6 text-muted-foreground sm:text-base">
          {series ? "Les séries apparaissent ici dès la publication de leur premier chapitre." : "Retrouvez ici les prochains chapitres publiés par la communauté."}
        </p>
        <Link to="/decouvrir" search={{ vue: series ? undefined : "series" }} className={featureAction}>
          {series ? "Voir les derniers chapitres" : "Voir les séries"} <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </FeaturePanel>
    );
  }

  const isSeries = "chapterCount" in item;
  const length = isSeries ? comicChapters(item.chapterCount) : comicPages(item.pageCount);
  const chapterSeries = isSeries ? null : item.series;
  const title = <h2 className={cn(featureTitle, "line-clamp-2")}>{item.title}</h2>;
  return (
    <FeaturePanel series={isSeries} cover={item.cover} chapter={isSeries ? undefined : item}>
      <p className="mb-2.5 flex items-center gap-2 font-mono text-xs font-bold tracking-wider text-accent-foreground uppercase sm:mb-3">
        <Sparkles className="size-4" aria-hidden="true" /> {isSeries ? "À la une" : "Dernier chapitre"}
      </p>
      {isSeries ? title : (
        <>
          <ChapterSeriesLink chapter={item} className="max-w-full rounded-sm hover:text-primary">{title}</ChapterSeriesLink>
          <p className="mt-2 flex max-w-full items-baseline gap-1 text-sm font-semibold text-accent-foreground">
            {chapterSeries && chapterSeries.title !== item.title && <span className="truncate">{chapterSeries.title} ·</span>}
            <ChapterNumberLink chapter={item} className="shrink-0" />
          </p>
        </>
      )}
      <p className="mt-3 flex max-w-full flex-wrap items-baseline gap-x-2 gap-y-1 text-sm font-medium wrap-anywhere text-accent-foreground">
        {item.creator && <span>Par {item.creator.name}</span>}
        <span className={cn(item.creator && "before:mr-2 before:content-['·']")}>{length}</span>
        {item.genre && <span className="before:mr-2 before:content-['·']">{item.genre}</span>}
      </p>
      {item.description?.trim() && (
        <p className="mt-3 line-clamp-3 max-w-lg text-sm leading-6 wrap-anywhere text-muted-foreground sm:text-base">
          {item.description}
        </p>
      )}
      {isSeries ? (
        <Link to="/series/$seriesId" params={{ seriesId: item._id }} className={featureAction}>
          Explorer la série <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      ) : (
        <Link to="/publications/$publicationId" params={{ publicationId: item._id }} className={featureAction}>
          Lire le chapitre <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      )}
    </FeaturePanel>
  );
}

export function DiscoverFeatureLoading({ series }: { series: boolean }) {
  return (
    <FeaturePanel series={series} illustrated>
      <div role="status" className="w-full space-y-3">
        <span className="sr-only">{series ? "Chargement des séries…" : "Chargement des chapitres…"}</span>
        <Skeleton aria-hidden="true" className="h-4 w-24 rounded-sm bg-primary/15 motion-reduce:animate-none" />
        <Skeleton aria-hidden="true" className="h-11 w-4/5 rounded-sm bg-primary/15 motion-reduce:animate-none sm:h-14" />
        <Skeleton aria-hidden="true" className="h-4 w-3/5 rounded-sm bg-primary/15 motion-reduce:animate-none" />
        <Skeleton aria-hidden="true" className="mt-5 h-11 w-36 rounded-md bg-primary/15 motion-reduce:animate-none" />
      </div>
    </FeaturePanel>
  );
}
