import type { DimensionGuide } from "@/lib/comic/smart-guides";
import { CanvasMeasurement, measurementLabel } from "./canvas-measurement";
import { layerPosition } from "./selection";

export function CanvasDimensionGuide({ guide, scale }: { guide: DimensionGuide; scale: number }) {
  const { axis, frames } = guide;
  const size = axis === "x" ? "width" : "height";
  const label = measurementLabel(frames[0][size]);

  return frames.map((frame, index) => (
    <div key={index} className="absolute" style={layerPosition(frame, scale)}>
      <CanvasMeasurement
        axis={axis}
        gap={{ from: 0, to: frame[size], position: -9 / scale }}
        scale={scale}
        label={label}
        labelRotation={-frame.rotation}
      />
    </div>
  ));
}
