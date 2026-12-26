import { useState, type CSSProperties, type ReactNode } from "react";
import { useResizeMeasurement } from "@/hooks/use-resize-measurement";
import { StudioResizeHandle } from "./studio-resize-handle";
import { useStudioIds } from "./studio-ids";

function measureColumns(element: HTMLDivElement) {
  const style = getComputedStyle(element);
  const pixels = (name: string) => Number.parseInt(style.getPropertyValue(name), 10) || 0;
  return {
    width: element.clientWidth,
    minLeft: pixels("--studio-left-min"),
    minRight: pixels("--studio-right-min"),
    minCanvas: pixels("--studio-canvas-min"),
  };
}

type Props = {
  left: ReactNode;
  right: ReactNode;
  children: ReactNode;
  closePanel?: () => void;
};

export function StudioLayout({ left, right, children, closePanel }: Props) {
  const ids = useStudioIds();
  const [ref, { width, minLeft, minRight, minCanvas }] = useResizeMeasurement(
    measureColumns, { width: 0, minLeft: 0, minRight: 0, minCanvas: 0 },
  );
  const [requested, setRequested] = useState({ left: 0, right: 0 });
  const extra = Math.max(0, width - minLeft - minRight - minCanvas);
  const fit = Math.min(1, extra / Math.max(1, requested.left + requested.right));
  const leftExtra = Math.floor(requested.left * fit);
  const rightExtra = Math.floor(requested.right * fit);

  return (
    <div
      ref={ref}
      className="studio-layout relative grid min-h-0 min-w-0 grid-cols-1"
      style={{ "--studio-left-extra": `${leftExtra}px`, "--studio-right-extra": `${rightExtra}px` } as CSSProperties}
    >
      {left}
      <div className="relative grid min-h-0 min-w-0 grid-cols-1 grid-rows-1">
        <StudioResizeHandle
          orientation="vertical"
          label="Redimensionner le panneau de gauche"
          controls={ids.left}
          min={minLeft}
          max={minLeft + extra - rightExtra}
          value={minLeft + leftExtra}
          onResize={(value) => setRequested({ left: value - minLeft, right: rightExtra })}
          className="absolute inset-y-0 -left-px hidden w-3 before:left-0 after:left-0 @min-[1040px]/canvas:block"
        />
        {children}
        <StudioResizeHandle
          orientation="vertical"
          label="Redimensionner le panneau de droite"
          controls={ids.right}
          reverse
          min={minRight}
          max={minRight + extra - leftExtra}
          value={minRight + rightExtra}
          onResize={(value) => setRequested({ left: leftExtra, right: value - minRight })}
          className="absolute inset-y-0 -right-px hidden w-3 before:right-0 after:right-0 @min-[1040px]/canvas:block"
        />
      </div>
      {right}
      {closePanel && (
        <button
          type="button"
          aria-label="Fermer le panneau"
          className="absolute inset-0 z-20 bg-foreground/15 @min-[1040px]/canvas:hidden"
          onClick={closePanel}
        />
      )}
    </div>
  );
}
