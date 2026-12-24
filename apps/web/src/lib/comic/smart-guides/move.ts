import type { Point } from "../geometry";
import type { Geometry, Layer } from "../model";
import type { GuideTargets } from "./candidates";
import { selectionGeometry } from "./selection";
import { solveSnap } from "./solve";
import { isFrame, roundGuideValue } from "./targets";
import type { GuideItem } from "./targets";

type Options = {
  targets: GuideTargets;
  excluded: ReadonlySet<string>;
  scale: number;
  matchGutters: boolean;
  origin?: Point;
};

function snapPosition(
  geometry: Geometry,
  position: Point,
  { targets, excluded, scale, matchGutters, origin = { x: 0, y: 0 } }: Options,
) {
  const proposed = { ...geometry, ...position };
  const fallback = {
    ...geometry,
    x: origin.x + Math.round(position.x - origin.x),
    y: origin.y + Math.round(position.y - origin.y),
  };
  return solveSnap(
    {
      proposed,
      samples: {
        x: { ...proposed, x: position.x + 1 },
        y: { ...proposed, y: position.y + 1 },
      },
      fallback,
      matchGutters,
      apply: (offset, axes) => ({
        ...proposed,
        x: axes.includes("x") ? origin.x + roundGuideValue(position.x + offset.x - origin.x) : fallback.x,
        y: axes.includes("y") ? origin.y + roundGuideValue(position.y + offset.y - origin.y) : fallback.y,
      }),
    },
    targets,
    excluded,
    scale,
  );
}

export function snapLayerPosition(layer: GuideItem, position: Point, targets: GuideTargets, scale: number) {
  const { geometry, guides } = snapPosition(layer, position, {
    targets, excluded: new Set([layer.id]), scale, matchGutters: isFrame(layer),
  });
  return { patch: { x: geometry.x, y: geometry.y }, guides };
}

export function snapSelectionMove(layers: Layer[], delta: Point, targets: GuideTargets, scale: number) {
  const origin = selectionGeometry(layers);
  if (!origin) return { offset: { x: Math.round(delta.x), y: Math.round(delta.y) }, guides: [] };

  const position = { x: origin.x + delta.x, y: origin.y + delta.y };
  const { geometry, guides } = snapPosition(origin, position, {
    targets,
    excluded: new Set(layers.map(({ id }) => id)),
    scale,
    matchGutters: layers.some((layer) => !layer.hidden && isFrame(layer)),
    origin,
  });
  const offset = { x: roundGuideValue(geometry.x - origin.x), y: roundGuideValue(geometry.y - origin.y) };
  return { offset, guides };
}
