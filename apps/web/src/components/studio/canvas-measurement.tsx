import type { Axis, Measurement } from "@/lib/comic/smart-guides";
import { cn } from "@/lib/utils";

const formatDistance = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });

export function measurementLabel(distance: number) {
  return formatDistance.format(distance);
}

type Props = {
  axis: Axis;
  gap: Measurement;
  scale: number;
  label: string;
  labelOffset?: number;
  labelRotation?: number;
};

export function CanvasMeasurement({ axis, gap, scale, label, labelOffset, labelRotation }: Props) {
  const vertical = axis === "y";
  const position = gap.position * scale - 0.5;
  const start = gap.from * scale;
  const length = (gap.to - gap.from) * scale;
  const cap = vertical ? "left-1/2 h-px w-2 -translate-x-1/2" : "top-1/2 h-2 w-px -translate-y-1/2";

  return (
    <div
      className={cn("absolute bg-current text-accent-foreground", vertical ? "w-px" : "h-px")}
      style={vertical
        ? { left: position, top: start, height: length }
        : { left: start, top: position, width: length }}
    >
      <span className={cn("absolute bg-current", cap, vertical ? "top-0" : "left-0")} />
      <span className={cn("absolute bg-current", cap, vertical ? "top-full" : "left-full")} />
      <span
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-sm bg-accent-foreground px-1.5 py-0.5 text-[10px] leading-3 font-semibold text-primary-foreground tabular-nums shadow-sm"
        style={{
          marginLeft: vertical ? labelOffset : undefined,
          marginTop: vertical ? undefined : labelOffset,
          rotate: labelRotation ? `${labelRotation}deg` : undefined,
        }}
      >
        {label}
      </span>
    </div>
  );
}
