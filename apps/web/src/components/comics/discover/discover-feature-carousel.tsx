import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ComicCardData } from "../comic-cards";
import { DiscoverFeatureEmpty, DiscoverFeatureSlide, featureFrame } from "./discover-feature";
import { useFeaturedCarousel } from "./use-featured-carousel";
import "./discover-feature.css";

export function DiscoverFeatureCarousel({ items, series }: { items: ComicCardData[]; series: boolean }) {
  const [hovering, setHovering] = useState(false);
  const [focusedSlide, setFocusedSlide] = useState<ComicCardData["_id"]>();
  const reading = hovering || items.some((item) => item._id === focusedSlide);
  const { index, isPlaying, selectedManually, showSlide, togglePlayback } = useFeaturedCarousel(items, reading);
  const item = items[index];
  if (!item) return <DiscoverFeatureEmpty series={series} />;

  const count = items.length;
  const hasControls = count > 1;

  return (
    <section
      aria-label={series ? "Séries récentes à la une" : "Chapitres récents à la une"}
      aria-roledescription={hasControls ? "carrousel" : undefined}
      className={featureFrame}
    >
      <div
        className="grid grid-cols-1"
        onPointerEnter={(event) => { if (event.pointerType === "mouse") setHovering(true); }}
        onPointerLeave={() => setHovering(false)}
      >
        {items.map((slide, position) => {
          const active = position === index;
          return (
            <div
              key={slide._id}
              role="group"
              aria-roledescription={hasControls ? "diapositive" : undefined}
              aria-label={hasControls ? `${position + 1} sur ${count}` : undefined}
              aria-hidden={!active}
              inert={!active}
              data-active={active ? "" : undefined}
              className={cn("discover-feature-slide flex min-w-0 flex-col", !active && "invisible")}
              onFocusCapture={() => setFocusedSlide(slide._id)}
              onBlurCapture={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) setFocusedSlide(undefined);
              }}
            >
              <DiscoverFeatureSlide item={slide} active={active} />
            </div>
          );
        })}
      </div>
      {hasControls && (
        <div role="group" aria-label="Navigation de la mise en avant" className="flex items-center justify-between gap-2 border-t px-3 py-1.5 sm:px-4">
          <Button
            type="button" variant="ghost" size="icon-lg" className="rounded-md text-muted-foreground"
            aria-label={isPlaying ? "Mettre le défilement en pause" : "Reprendre le défilement automatique"}
            onClick={togglePlayback}
          >
            {isPlaying ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
          </Button>
          <div className="flex items-center gap-0.5">
            <Button
              type="button" variant="outline" size="icon-lg" className="rounded-md"
              aria-label={series ? "Série précédente" : "Chapitre précédent"}
              onClick={() => showSlide((index + count - 1) % count)}
            >
              <ChevronLeft aria-hidden="true" />
            </Button>
            {items.map((slide, position) => (
              <Button
                key={slide._id} type="button" variant="ghost" size="icon-lg" className="rounded-md"
                aria-label={`Afficher ${slide.title} (${position + 1} sur ${count})`}
                aria-current={position === index ? "true" : undefined}
                onClick={() => showSlide(position)}
              >
                <span aria-hidden="true" className={cn(
                  "h-2 w-2 rounded-full bg-muted-foreground motion-safe:transition-[width,background-color]",
                  position === index && "w-5 bg-brand",
                )} />
              </Button>
            ))}
            <Button
              type="button" variant="outline" size="icon-lg" className="rounded-md"
              aria-label={series ? "Série suivante" : "Chapitre suivant"}
              onClick={() => showSlide((index + 1) % count)}
            >
              <ChevronRight aria-hidden="true" />
            </Button>
          </div>
          <span role="status" className="sr-only">
            {selectedManually ? `${item.title}, ${index + 1} sur ${count}` : ""}
          </span>
        </div>
      )}
    </section>
  );
}
