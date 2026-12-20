import { Link } from "@tanstack/react-router";
import { BookOpen, Layers3, PenTool } from "lucide-react";
import { useLayoutEffect, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { ChapterSeriesLink } from "../chapter-links";
import { CreatorArt } from "../creators/creator-art";
import type { FeaturedItem } from "./discover-feature";

const coverSlot = "relative isolate grid aspect-video min-w-0 place-items-center overflow-hidden border-b bg-muted text-muted-foreground md:aspect-auto md:min-h-72 md:border-r md:border-b-0 lg:min-h-80";
const coverPlaceholder = "absolute inset-0 bg-foreground/6 motion-reduce:animate-none";

export function DiscoverFeatureCoverLoading() {
  return <div aria-hidden="true" className={coverSlot}><Skeleton className={coverPlaceholder} /></div>;
}

export function DiscoverFeatureCover({ item, active, visible, onReady }: {
  item: FeaturedItem;
  active: boolean;
  visible: boolean;
  onReady: (item: FeaturedItem) => void;
}) {
  const [status, setStatus] = useState<"loading" | "wide" | "portrait" | "gallery" | "failed">("loading");
  const isSeries = "chapterCount" in item;
  const creator = "rank" in item ? item : null;
  const Icon = creator ? PenTool : isSeries ? Layers3 : BookOpen;
  const original = "featureCover" in item ? item.featureCover : creator?.series[0]?.featureCover;
  const cover = status === "failed" ? null : original ?? item.cover;
  const loading = !!cover && status === "loading";

  useLayoutEffect(() => {
    if (active && !loading) onReady(item);
  }, [active, loading, item, onReady]);

  // La ref mesure les couvertures en cache avant le premier affichage, sans attendre onLoad.
  function measureCover(image: HTMLImageElement | null) {
    if (!image?.naturalWidth) return;
    setStatus(image.naturalWidth >= image.naturalHeight * (4 / 3) ? "wide" : "portrait");
  }

  const works = creator?.series.filter((work) => work.cover).map(work => ({
    ...work, cover: work.featureCover ?? work.cover,
  }));
  if (works && works.length > 1) {
    function checkGallery(element: HTMLDivElement | null) {
      if (element && [...element.querySelectorAll("img")].every((image) => image.complete)) setStatus("gallery");
    }
    return (
      <div
        className={cn(coverSlot, "overflow-clip")} ref={loading ? checkGallery : undefined}
        onLoadCapture={(event) => checkGallery(event.currentTarget)}
        onErrorCapture={(event) => checkGallery(event.currentTarget)}
      >
        <CreatorArt series={works} featured />
      </div>
    );
  }

  const className = cn(coverSlot, "focus-visible:z-10 focus-visible:-outline-offset-4");
  const artwork = cover ? (
    <>
      {loading && <Skeleton aria-hidden="true" className={coverPlaceholder} />}
      {visible && status === "portrait" && (
        <img src={cover} alt="" aria-hidden="true" className="absolute inset-0 size-full scale-110 object-cover opacity-45 blur-xl" />
      )}
      <img
        src={cover} alt={`Couverture de « ${works?.[0]?.title ?? item.title} »`} decoding="async" fetchPriority={active ? "high" : "low"}
        ref={loading ? measureCover : undefined}
        className={cn(
          "absolute inset-0 size-full",
          loading && "invisible",
          status === "portrait" && "object-contain p-4 drop-shadow-xl sm:p-5",
          status === "wide" && "object-cover object-[center_40%]",
        )}
        onLoad={({ currentTarget }) => measureCover(currentTarget)}
        onError={() => setStatus("failed")}
      />
    </>
  ) : <Icon className="size-9" aria-hidden="true" />;

  if ("rank" in item) {
    const work = works?.[0];
    return work ? (
      <Link to="/series/$seriesId" params={{ seriesId: work._id }} className={className} aria-label={`Voir la série ${work.title}`}>
        {artwork}
      </Link>
    ) : (
      <Link to="/createurs/$creatorId" params={{ creatorId: item._id }} className={className} aria-label={`Voir le profil de ${item.name}`}>
        {artwork}
      </Link>
    );
  }
  return isSeries ? (
    <Link to="/series/$seriesId" params={{ seriesId: item._id }} className={className} aria-label={`Explorer la série ${item.title}`}>
      {artwork}
    </Link>
  ) : <ChapterSeriesLink chapter={item} className={className}>{artwork}</ChapterSeriesLink>;
}
