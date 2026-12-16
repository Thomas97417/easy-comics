import { Link } from "@tanstack/react-router";
import { BookOpen, Layers3 } from "lucide-react";
import { useLayoutEffect, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { ChapterSeriesLink } from "../chapter-links";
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
  const [status, setStatus] = useState<"loading" | "wide" | "portrait" | "failed">("loading");
  const isSeries = "chapterCount" in item;
  const Icon = isSeries ? Layers3 : BookOpen;
  const cover = status === "failed" ? null : item.cover;
  const loading = !!cover && status === "loading";

  useLayoutEffect(() => {
    if (active && !loading) onReady(item);
  }, [active, loading, item, onReady]);

  // La ref mesure les couvertures en cache avant le premier affichage, sans attendre onLoad.
  function measureCover(image: HTMLImageElement | null) {
    if (!image?.naturalWidth) return;
    setStatus(image.naturalWidth >= image.naturalHeight * (4 / 3) ? "wide" : "portrait");
  }

  const className = cn(coverSlot, "focus-visible:z-10 focus-visible:-outline-offset-4");
  const artwork = cover ? (
    <>
      {loading && <Skeleton aria-hidden="true" className={coverPlaceholder} />}
      {visible && status === "portrait" && (
        <img src={cover} alt="" aria-hidden="true" className="absolute inset-0 size-full scale-110 object-cover opacity-45 blur-xl" />
      )}
      <img
        src={cover} alt={`Couverture de « ${item.title} »`} decoding="async" fetchPriority={active ? "high" : "low"}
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

  return isSeries ? (
    <Link to="/series/$seriesId" params={{ seriesId: item._id }} className={className} aria-label={`Explorer la série ${item.title}`}>
      {artwork}
    </Link>
  ) : <ChapterSeriesLink chapter={item} className={className}>{artwork}</ChapterSeriesLink>;
}
