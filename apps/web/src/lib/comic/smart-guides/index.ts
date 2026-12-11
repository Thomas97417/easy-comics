import { resizeFromHandle, resizeFromSize, rotate, rotatedBounds, scaleFromHandle } from "../geometry";
import type { Point, ResizeHandle } from "../geometry";
import type { ComicPage, Geometry, Layer } from "../model";
import type { GuideTargets } from "./candidates";
import { solveSnap } from "./solve";
import { spacingTargets } from "./spacing";
import { projectBounds, visibleLayerBounds } from "./targets";
import type { Axis } from "./targets";

export type { SmartGuide } from "./candidates";
export type { SpacingGuide } from "./spacing";

export function smartGuideTargets(page: ComicPage): GuideTargets {
  const bounds = { x: 0, y: 0, width: page.width, height: page.height };
  const visible = visibleLayerBounds(page);
  const along = (axis: Axis) => {
    const sheet = projectBounds(bounds, axis);
    const layers = visible.map((layer) => ({
      ...projectBounds(layer, axis),
      id: layer.id,
      kind: layer.kind,
    }));
    return { page: sheet, layers, spacing: spacingTargets(layers, sheet) };
  };
  return { x: along("x"), y: along("y") };
}

function roundGuideValue(value: number) {
  return Number(value.toFixed(3));
}

export function snapLayerPosition(
  layer: Layer,
  position: Point,
  targets: GuideTargets,
  scale: number,
) {
  const proposed = { ...layer, ...position };
  const bounds = rotatedBounds(proposed);
  const fallback = { ...layer, x: Math.round(position.x), y: Math.round(position.y) };
  const { geometry, guides } = solveSnap(
    {
      bounds,
      samples: { x: { ...bounds, x: bounds.x + 1 }, y: { ...bounds, y: bounds.y + 1 } },
      fallback,
      apply: (offset, axes) => ({
        ...proposed,
        x: axes.includes("x") ? roundGuideValue(position.x + offset.x) : fallback.x,
        y: axes.includes("y") ? roundGuideValue(position.y + offset.y) : fallback.y,
      }),
    },
    targets,
    layer.id,
    scale,
  );
  return { patch: { x: geometry.x, y: geometry.y }, guides };
}

function resizeSample(
  proposed: Geometry,
  layer: Layer,
  handle: ResizeHandle,
  offset: Point,
  keepAspect: boolean,
) {
  const local = rotate(offset, -layer.rotation);
  const scaleChange = keepAspect ? scaleFromHandle(layer, local, handle) - 1 : 0;
  const patch = resizeFromSize(layer, handle, {
    width: proposed.width + (keepAspect ? layer.width * scaleChange : handle.x * local.x),
    height: proposed.height + (keepAspect ? layer.height * scaleChange : handle.y * local.y),
  });
  return rotatedBounds({ ...patch, rotation: layer.rotation });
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
  const { geometry, guides } = solveSnap(
    {
      bounds: rotatedBounds(proposed),
      samples: {
        x: resizeSample(proposed, layer, handle, { x: 1, y: 0 }, keepAspect),
        y: resizeSample(proposed, layer, handle, { x: 0, y: 1 }, keepAspect),
      },
      fallback: { ...fallback, rotation: layer.rotation },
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
    layer.id,
    scale,
  );
  const { x, y, width, height } = geometry;
  return { patch: { x, y, width, height }, guides };
}
