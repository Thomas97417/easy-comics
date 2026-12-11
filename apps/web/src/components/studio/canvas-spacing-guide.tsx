import type { SpacingGuide } from "@/lib/comic/smart-guides";
import { cn } from "@/lib/utils";

const formatDistance = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });

export function CanvasSpacingGuide({ guide, scale }: { guide: SpacingGuide; scale: number }) {
  const vertical = guide.axis === "y";
  const position = guide.position * scale - 0.5;
  const label = formatDistance.format(guide.distance);
  const labelWidth = label.length * 6 + 10;
  const centerDistance = (guide.gaps[1].from - guide.gaps[0].to + guide.distance) * scale;
  const stagger = centerDistance < (vertical ? 18 : labelWidth);
  const cap = vertical ? "left-1/2 h-px w-2 -translate-x-1/2" : "top-1/2 h-2 w-px -translate-y-1/2";

  return guide.gaps.map(({ from, to }, index) => {
    const start = from * scale;
    const length = (to - from) * scale;
    const labelOffset = stagger ? (index === 0 ? -1 : 1) * (vertical ? labelWidth / 2 : 9) : 0;
    return (
      <div
        key={index}
        className={cn("absolute bg-current text-accent-foreground", vertical ? "w-px" : "h-px")}
        style={
          vertical
            ? { left: position, top: start, height: length }
            : { left: start, top: position, width: length }
        }
      >
        <span className={cn("absolute bg-current", cap, vertical ? "top-0" : "left-0")} />
        <span className={cn("absolute bg-current", cap, vertical ? "top-full" : "left-full")} />
        <span
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-sm bg-accent-foreground px-1.5 py-0.5 text-[10px] leading-3 font-semibold text-primary-foreground tabular-nums shadow-sm"
          style={vertical ? { marginLeft: labelOffset } : { marginTop: labelOffset }}
        >
          {label}
        </span>
      </div>
    );
  });
}
