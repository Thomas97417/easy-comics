import type { ReactNode } from "react";
import type { PageSpread } from "@/lib/comic/spreads";
import { cn } from "@/lib/utils";
import { ComicSurface } from "../comic-surface";

export type CanvasSpread = PageSpread & { select: (id: string) => void };

type Props = {
  spread: CanvasSpread;
  active: string;
  scale: number;
  selectable: boolean;
  children: ReactNode;
};

export function SpreadCanvas({ spread, active, scale, selectable, children }: Props) {
  const { left, right } = spread;
  return (
    <div role="group" aria-label="Double page" className="relative isolate flex items-start">
      {[left, right].map(page => {
        const current = page.id === active;
        return (
          <div key={page.id} className="relative shrink-0" style={{ width: page.width * scale, height: page.height * scale }}>
            <button type="button" aria-label={`Activer ${page.name}`} aria-pressed={current} disabled={!selectable}
              onClick={() => { if (!current) spread.select(page.id); }}
              className={cn("absolute bottom-full left-1/2 mb-1.5 max-w-full -translate-x-1/2 truncate rounded-md px-2 py-1 text-[11px] font-medium",
                current ? "bg-accent text-primary" : "cursor-pointer text-muted-foreground hover:bg-background hover:text-foreground")}>
              {page.name}
            </button>
            {current ? children : (
              <button type="button" aria-label={`Modifier ${page.name}`} disabled={!selectable}
                data-annotation-page={page.id} data-facing-page={page.id}
                className="studio-paper relative block size-full enabled:cursor-pointer enabled:hover:ring-2 enabled:hover:ring-primary/60"
                onClick={() => spread.select(page.id)}>
                <ComicSurface page={page} className="block size-full" />
              </button>
            )}
          </div>
        );
      })}
      <span aria-label="Repère de reliure" role="img"
        className="pointer-events-none absolute top-0 z-30 w-px border-l border-dashed border-black/50 shadow-[1px_0_0_#ffffff66] before:absolute before:-top-3 before:h-3 before:w-px before:bg-primary after:absolute after:top-full after:h-3 after:w-px after:bg-primary"
        style={{ left: left.width * scale, height: Math.min(left.height, right.height) * scale }} />
    </div>
  );
}
