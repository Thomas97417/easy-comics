import { clamp } from "@/lib/comic/geometry";
import type { ComicPage } from "@/lib/comic/model";
import type { AlignmentGuide } from "@/lib/comic/smart-guides";
import { cn } from "@/lib/utils";

type Props = {
  guides?: AlignmentGuide[];
  page: Pick<ComicPage, "width" | "height">;
  scale: number;
};

export function CanvasAlignmentGuides({ guides, page, scale }: Props) {
  if (!guides?.length) return null;

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
      {guides.map(({ axis, position, from, to }) => {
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
  );
}
