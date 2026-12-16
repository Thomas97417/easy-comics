import { Link } from "@tanstack/react-router";
import { ArrowRight, BookOpen, Layers3 } from "lucide-react";
import type { ReactNode } from "react";
import { CompactCount } from "@/components/compact-count";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { FeaturedCreator } from "@/lib/comic/creator-ranking";
import { comicPages } from "@/lib/comic/format";
import { cn } from "@/lib/utils";
import { ChapterNumberLink, ChapterSeriesLink } from "../chapter-links";
import type { RecentChapterData, SeriesCardData } from "../comic-cards";
import { ComicEmpty } from "../comic-layout";
import { ComicChapters, ComicComments, ComicLikes, ComicViews } from "../comic-stats";
import { CreatorFeatureDetails } from "../creators/creator-feature-details";
import { DiscoverFeatureCover, DiscoverFeatureCoverLoading } from "./discover-feature-cover";
import { useFeaturedSlides } from "./use-featured-carousel";

export type FeaturedItem = RecentChapterData | SeriesCardData | FeaturedCreator;
export type FeatureKind = "chapter" | "series" | "creator";

export const featureFrame = "overflow-hidden rounded-xl border bg-card";
const featureLayout = "grid min-w-0 grid-cols-1 grid-rows-[auto_auto] md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] md:grid-rows-1";
// Les trois carrousels et leur chargement réservent le même espace au-dessus des onglets.
const featureCopy = "@container flex h-84 min-w-0 flex-col items-start justify-center px-5 sm:px-7 md:h-88 lg:h-92 lg:px-9 xl:h-96";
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

export function DiscoverFeature({ items, activeItem, kind, children }: {
  items: FeaturedItem[];
  activeItem: FeaturedItem | undefined;
  kind: FeatureKind;
  children: ReactNode;
}) {
  const { slides, show, finish } = useFeaturedSlides(items, activeItem);

  return (
    <div className={featureLayout}>
      {!slides.length && (
        <>
          <DiscoverFeatureCoverLoading />
          <DiscoverFeatureLoading kind={kind} />
        </>
      )}
      {slides.map(({ key, item, active, visible, interactive, entering, leaving }, position) => (
        <div
          key={key}
          role="group"
          aria-roledescription={items.length > 1 ? "diapositive" : undefined}
          aria-label={interactive && items.length > 1 ? `${position + 1} sur ${items.length}` : undefined}
          aria-hidden={!interactive}
          inert={!interactive}
          data-active={interactive ? "" : undefined}
          className={cn(
            "col-span-full row-span-full grid min-w-0 grid-cols-subgrid grid-rows-subgrid bg-card",
            !visible && "invisible",
            entering && "discover-feature-enter z-10",
          )}
          onAnimationEnd={(event) => {
            if (entering && event.target === event.currentTarget) finish();
          }}
        >
          <DiscoverFeatureCover item={item} active={active} visible={visible} onReady={show} />
          <div className={cn(featureCopy, entering && "discover-copy-enter", leaving && "discover-copy-leave")}>
            <DiscoverFeatureDetails item={item} />
          </div>
        </div>
      ))}
      {children}
    </div>
  );
}

function DiscoverFeatureDetails({ item }: { item: FeaturedItem }) {
  if ("rank" in item) return <CreatorFeatureDetails creator={item} actionClass={featureAction} />;
  const isSeries = "chapterCount" in item;
  const formatOrPages = item.webtoon ? "Webtoon" : isSeries ? "Planches" : <CompactCount count={item.pageCount} format={comicPages} />;
  const chapterSeries = isSeries ? null : item.series;
  const title = (
    <h2 className="comic-type line-clamp-2 text-[clamp(2rem,4.2vw,3.75rem)] wrap-anywhere">
      {item.title}
    </h2>
  );

  return (
    <>
      {isSeries ? title : (
        <ChapterSeriesLink chapter={item} className="max-w-full rounded-sm hover:text-primary">{title}</ChapterSeriesLink>
      )}
      <div className="mt-2 flex max-w-full flex-wrap items-center gap-x-5 gap-y-1.5 text-sm font-semibold">
        {!isSeries && (
          <p className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
            <ChapterNumberLink
              chapter={item} icon={<BookOpen className="size-4" aria-hidden="true" />}
              className="inline-flex shrink-0 items-center gap-1.5 text-primary"
            />
            {chapterSeries && chapterSeries.title !== item.title && (
              <span className="truncate" title={chapterSeries.title}>· {chapterSeries.title}</span>
            )}
          </p>
        )}
        <div className="flex gap-4 whitespace-nowrap tabular-nums @max-[18rem]:gap-2 @max-[18rem]:text-xs [&_svg]:text-primary">
          {isSeries && <ComicChapters count={item.chapterCount} />}
          <ComicViews count={item.viewCount} />
          <ComicLikes count={item.likeCount} />
          {!isSeries && <ComicComments count={item.commentCount} />}
        </div>
      </div>
      <p className="mt-3 flex max-w-full items-baseline gap-2 text-sm font-medium whitespace-nowrap text-muted-foreground">
        {item.creator && (
          <span className="truncate">
            Par <Link
              to="/createurs/$creatorId" params={{ creatorId: item.creator._id }}
              className="font-bold text-foreground hover:text-primary hover:underline"
            >
              {item.creator.name}
            </Link>
          </span>
        )}
        <span className={cn(item.creator && "before:mr-2 before:content-['·']")}>{formatOrPages}</span>
        {item.genre && <span className="truncate before:mr-2 before:content-['·']">{item.genre}</span>}
      </p>
      <p className="mt-3 line-clamp-3 h-[3lh] w-full max-w-lg shrink-0 text-sm leading-6 wrap-anywhere text-muted-foreground sm:text-base">
        {item.description?.trim()}
      </p>
      {isSeries ? (
        <Link to="/series/$seriesId" params={{ seriesId: item._id }} className={cn(featureAction, "mt-5")}>
          Explorer la série <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      ) : (
        <Link to="/publications/$publicationId" params={{ publicationId: item._id }} className={cn(featureAction, "mt-5")}>
          Lire le chapitre <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      )}
    </>
  );
}

function DiscoverFeatureLoading({ kind }: { kind: FeatureKind }) {
  const content = { series: "séries", chapter: "chapitres", creator: "créateurs" };
  return (
    <div role="status" className={featureCopy}>
      <span className="sr-only">Chargement des {content[kind]}…</span>
      <Skeleton className={cn(placeholder, "h-9 w-full max-w-[26rem] md:h-14")} />
      <Skeleton className={cn(placeholder, "mt-2 h-5 w-24")} />
      <Skeleton className={cn(placeholder, "mt-3 h-5 w-3/4 max-w-64")} />
      <Skeleton className={cn(placeholder, "mt-5 h-11 w-36 rounded-md")} />
    </div>
  );
}
