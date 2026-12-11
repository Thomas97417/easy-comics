import { resizeFromHandle, resizeFromSize, rotate, scaleFromHandle } from "../geometry";
import type { Point, ResizeHandle } from "../geometry";
import type { Geometry, Layer } from "../model";
import type { GuideTargets } from "./candidates";
import { solveSnap } from "./solve";
import { isFrame, roundGuideValue } from "./targets";

function resizeSample(
  proposed: Geometry,
  layer: Layer,
  handle: ResizeHandle,
  offset: Point,
  keepAspect: boolean,
): Geometry {
  const local = rotate(offset, -layer.rotation);
  const scaleChange = keepAspect ? scaleFromHandle(layer, local, handle) - 1 : 0;
  const patch = resizeFromSize(layer, handle, {
    width: proposed.width + (keepAspect ? layer.width * scaleChange : handle.x * local.x),
    height: proposed.height + (keepAspect ? layer.height * scaleChange : handle.y * local.y),
  });
  return { ...patch, rotation: layer.rotation };
}

export function snapLayerResize(
  layer: Layer,
  delta: Point,
  handle: ResizeHandle,
  keepAspect: boolean,
  targets: GuideTargets,
  scale: number,
) {
  const fallback = resizeFromHandle(layer, delta, handle, keepAspect);
  const fractional = resizeFromHandle(layer, delta, handle, keepAspect, "fractional");
  if (fractional.width === layer.width && fractional.height === layer.height)
    return { patch: fallback, guides: [] };

  const proposed = { ...fractional, rotation: layer.rotation };
  const frame = isFrame(layer);
  const { geometry, guides } = solveSnap(
    {
      proposed,
      samples: {
        x: resizeSample(proposed, layer, handle, { x: 1, y: 0 }, keepAspect),
        y: resizeSample(proposed, layer, handle, { x: 0, y: 1 }, keepAspect),
      },
      fallback: { ...fallback, rotation: layer.rotation },
      matchDimensions: frame,
      matchGutters: frame,
      apply: (offset) => {
        const corrected = { x: delta.x + offset.x, y: delta.y + offset.y };
        const { x, y, width, height } = resizeFromHandle(
          layer, corrected, handle, keepAspect, "fractional",
        );
        return {
          x: roundGuideValue(x),
          y: roundGuideValue(y),
          width: roundGuideValue(width),
          height: roundGuideValue(height),
          rotation: layer.rotation,
        };
      },
    },
    targets,
    new Set([layer.id]),
    scale,
  );
  const { x, y, width, height } = geometry;
  return { patch: { x, y, width, height }, guides };
}
