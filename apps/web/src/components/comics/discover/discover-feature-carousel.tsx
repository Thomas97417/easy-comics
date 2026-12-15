import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ComicCardData } from "../comic-cards";
import { DiscoverFeature, DiscoverFeatureEmpty, featureFrame } from "./discover-feature";
import { useFeaturedCarousel } from "./use-featured-carousel";
import "./discover-feature.css";

const controlClass = "rounded-full hover:bg-white/15 hover:text-white focus-visible:ring-white dark:hover:bg-white/15";

export function DiscoverFeatureCarousel({ items, series }: { items: ComicCardData[]; series: boolean }) {
  const [hovering, setHovering] = useState(false);
  const [focusedSlide, setFocusedSlide] = useState<ComicCardData["_id"]>();
  const reading = hovering || items.some((item) => item._id === focusedSlide);
  const { index, selectedManually, showSlide } = useFeaturedCarousel(items, reading);
  const item = items[index];
  if (!item) return <DiscoverFeatureEmpty series={series} />;

  const count = items.length;
  const hasControls = count > 1;

  return (
    <section
      aria-label={series ? "Séries récentes à la une" : "Chapitres récents à la une"}
      aria-roledescription={hasControls ? "carrousel" : undefined}
      className={featureFrame}
      onPointerEnter={(event) => { if (event.pointerType === "mouse") setHovering(true); }}
      onPointerLeave={() => setHovering(false)}
      onFocusCapture={(event) => { if (event.target.closest("a")) setFocusedSlide(item._id); }}
      onBlurCapture={() => setFocusedSlide(undefined)}
    >
      <DiscoverFeature items={items} activeItem={item}>
        {hasControls && (
          <div
            role="group" aria-label="Navigation de la mise en avant"
            className="z-20 col-start-1 row-start-1 mb-3 flex items-center justify-self-center self-end rounded-full bg-[#141413]/80 p-0.5 text-white shadow-sm ring-1 ring-white/20 backdrop-blur-md sm:mb-4"
          >
            <Button
              type="button" variant="ghost" size="icon-lg" className={controlClass}
              aria-label={series ? "Série précédente" : "Chapitre précédent"}
              onClick={() => showSlide((index + count - 1) % count)}
            >
              <ChevronLeft aria-hidden="true" />
            </Button>
            {items.map((slide, position) => (
              <Button
                key={slide._id} type="button" variant="ghost" size="icon-lg" className={cn(controlClass, "w-7")}
                aria-label={`Afficher ${slide.title} (${position + 1} sur ${count})`}
                aria-current={position === index ? "true" : undefined}
                onClick={() => showSlide(position)}
              >
                <span aria-hidden="true" className={cn(
                  "h-2 w-2 rounded-full bg-white/70 motion-safe:transition-[width,background-color]",
                  position === index && "w-5 bg-brand",
                )} />
              </Button>
            ))}
            <Button
              type="button" variant="ghost" size="icon-lg" className={controlClass}
              aria-label={series ? "Série suivante" : "Chapitre suivant"}
              onClick={() => showSlide((index + 1) % count)}
            >
              <ChevronRight aria-hidden="true" />
            </Button>
            <span role="status" className="sr-only">
              {selectedManually ? `${item.title}, ${index + 1} sur ${count}` : ""}
            </span>
          </div>
        )}
      </DiscoverFeature>
    </section>
  );
}
