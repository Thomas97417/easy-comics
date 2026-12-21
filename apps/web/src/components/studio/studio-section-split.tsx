import { useState, type CSSProperties, type ReactNode } from "react";
import { useResizeMeasurement } from "@/hooks/use-resize-measurement";
import { clamp } from "@/lib/comic/geometry";
import { StudioResizeHandle } from "./studio-resize-handle";
import { useStudioIds } from "./studio-ids";

const measureHeight = (element: HTMLDivElement) => element.clientHeight;

export function StudioSectionSplit({ pages, children }: { pages: ReactNode; children: ReactNode }) {
  const ids = useStudioIds();
  const [ref, height] = useResizeMeasurement(measureHeight, 0);
  const [share, setShare] = useState(0.5);
  const available = Math.max(0, height - 1);
  const min = Math.min(108, Math.floor(available * 0.4));
  const max = available - Math.min(140, Math.floor(available * 0.5));
  const pagesHeight = clamp(Math.round(available * share), min, max);

  return (
    <div
      ref={ref}
      className="studio-section-split flex min-h-0 flex-1 flex-col"
      style={available ? { "--studio-pages-height": `${pagesHeight}px` } as CSSProperties : undefined}
    >
      {pages}
      <div className="relative shrink-0 border-t">
        <StudioResizeHandle
          orientation="horizontal"
          label="Redimensionner les sections Pages et Calques"
          controls={`${ids.pages}-section`}
          min={min}
          max={max}
          value={pagesHeight}
          onResize={(value) => setShare(value / available)}
          className="studio-section-resize absolute inset-x-0 -top-2 h-4"
        />
      </div>
      {children}
    </div>
  );
}
