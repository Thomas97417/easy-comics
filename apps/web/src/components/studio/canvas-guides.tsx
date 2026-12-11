import { clamp } from "@/lib/comic/geometry";
import type { ComicPage } from "@/lib/comic/model";
import { pageMargin } from "@/lib/comic/page-margins";
import type { SmartGuide } from "@/lib/comic/smart-guides";
import { cn } from "@/lib/utils";
import { CanvasDimensionGuide } from "./canvas-dimension-guide";
import { CanvasSpacingGuide } from "./canvas-spacing-guide";

type Props = {
  guides: SmartGuide[];
  page: ComicPage;
  scale: number;
};

export function CanvasGuides({ guides, page, scale }: Props) {
  const margin = pageMargin(page);
  if (!guides.length && !margin) return null;

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-20">
      {margin > 0 && (
        <div className="absolute border border-dashed border-primary/45" style={{ inset: margin * scale }} />
      )}
      <div className="absolute inset-0 overflow-hidden">
        {guides.map((guide) => {
          if (guide.kind !== "alignment") return null;
          const { axis, position, from, to } = guide;
          const vertical = axis === "x";
          const size = (vertical ? page.width : page.height) * scale;
          const offset = clamp(position * scale - 0.5, 0, size - 1);
          const start = from * scale;
          const length = (to - from) * scale;
          return (
            <div
              key={axis}
              className={cn(
                "absolute border-dashed border-accent-foreground drop-shadow-[0_0_1px_white]",
                vertical ? "border-l" : "border-t",
              )}
              style={
                vertical
                  ? { left: offset, top: start, height: length }
                  : { top: offset, left: start, width: length }
              }
            />
          );
        })}
      </div>
      {guides.map((guide) => guide.kind === "spacing" && (
        <CanvasSpacingGuide key={guide.axis} guide={guide} scale={scale} />
      ))}
      {guides.map((guide) => guide.kind === "dimension" && (
        <CanvasDimensionGuide key={guide.axis} guide={guide} scale={scale} />
      ))}
    </div>
  );
}
