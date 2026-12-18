import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { ComicPage } from "@/lib/comic/model";
import { cn } from "@/lib/utils";
import { ComicSurface } from "./comic-surface";

// Mesurer la bande par rapport à son propre défilement, y compris au retour
// d’un aperçu modal et pendant le changement de zoom.
function useVisibleSequences(pages: ComicPage[]) {
  const strip = useRef<HTMLDivElement>(null);
  const [[first, last], setRange] = useState([0, 2]);
  useLayoutEffect(() => {
    const element = strip.current;
    const viewport = element?.closest<HTMLElement>("[data-sequence-viewport]");
    if (!element || !viewport) return;
    const measure = () => {
      const area = viewport.getBoundingClientRect();
      const bounds = element.getBoundingClientRect();
      const buffer = Math.max(600, area.height);
      let top = bounds.top;
      let first = 0;
      let last = 0;
      for (const [i, page] of pages.entries()) {
        if (top > area.bottom + buffer) break;
        top += (page.height + (page.gapAfter ?? 0)) * bounds.width / page.width;
        if (top < area.top - buffer) first = i + 1;
        last = i;
      }
      setRange((old) => old[0] === first && old[1] === last ? old : [first, last]);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    observer.observe(element);
    viewport.addEventListener("scroll", measure, { passive: true });
    return () => {
      viewport.removeEventListener("scroll", measure);
      observer.disconnect();
    };
  }, [pages]);
  return { strip, first, last };
}

export type StripProps = {
  pages: ComicPage[];
  active?: string;
  select?: (id: string) => void;
  guide?: boolean;
};

export function SequenceStrip({ pages, active, select, guide, children }: StripProps & { children?: ReactNode }) {
  const { strip, first, last } = useVisibleSequences(pages);
  return (
    <div ref={strip} className="relative w-full shadow-lg">
      {guide && (
        <div aria-hidden className="pointer-events-none absolute inset-0 z-30">
          <div className="sticky top-2 aspect-[9/19.5] w-full border-2 border-dashed border-brand/80">
            <span className="absolute top-0 right-0 bg-brand px-2 py-1 text-[10px] font-bold text-white">9 × 19,5</span>
          </div>
        </div>
      )}
      {pages.map((page, i) => (
        <div key={page.id} data-active-sequence={active === page.id || undefined}
          className={cn("relative", active === page.id && "z-10 ring-2 ring-primary/60")}
          style={{ backgroundColor: page.background, paddingBottom: `${100 * (page.gapAfter ?? 0) / page.width}%` }}
        >
          {active === page.id ? children : (
            <>
              <div data-annotation-page={page.id} style={{ aspectRatio: page.width / page.height }}>
                {i >= first && i <= last && <ComicSurface page={page} className="block size-full" previewWidth={720} />}
              </div>
              {select && <button type="button" className="absolute inset-0 cursor-pointer hover:ring-2 hover:ring-primary/40 hover:ring-inset"
                aria-label={`Modifier ${page.name}`} onClick={() => select(page.id)} />}
            </>
          )}
          {active && <span className={cn(
            "pointer-events-none absolute top-0 right-full mr-1 rounded px-1 text-[10px] font-bold tabular-nums",
            active === page.id ? "bg-primary text-primary-foreground" : "text-muted-foreground",
          )}>{i + 1}</span>}
        </div>
      ))}
    </div>
  );
}
