import type { SpacingGuide } from "@/lib/comic/smart-guides";
import { CanvasMeasurement, measurementLabel } from "./canvas-measurement";

export function CanvasSpacingGuide({ guide, scale }: { guide: SpacingGuide; scale: number }) {
  const { axis, gaps, distance } = guide;
  const vertical = axis === "y";
  const labels = gaps.map(({ from, to }) => measurementLabel(distance ?? to - from));
  const width = Math.max(...labels.map((label) => label.length * 6 + 12));
  const [first, second] = gaps;
  const stagger = second &&
    Math.abs(first.from + first.to - second.from - second.to) * scale / 2 < (vertical ? 16 : width) &&
    Math.abs(first.position - second.position) * scale < (vertical ? width : 16);

  return gaps.map((gap, index) => (
    <CanvasMeasurement
      key={index}
      axis={axis}
      gap={gap}
      scale={scale}
      label={labels[index]}
      labelOffset={stagger ? (index === 0 ? -1 : 1) * (vertical ? width / 2 : 9) : undefined}
    />
  ));
}
