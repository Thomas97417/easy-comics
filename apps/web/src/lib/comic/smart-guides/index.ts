import type { ComicPage, Layer } from "../model";
import { pageMargin } from "../page-margins";
import type { GuideTargets } from "./candidates";
import { spacingTargets } from "./spacing";
import { projectBounds, visibleLayerBounds } from "./targets";
import type { Axis, Bounds, GuideItem } from "./targets";

export type { GuideTargets, SmartGuide } from "./candidates";
export type { DimensionGuide } from "./dimensions";
export type { Measurement, SpacingGuide } from "./spacing";
export type { Axis } from "./targets";
export { snapDistanceInPixels } from "./targets";
export { measureSelection } from "./measure";
export { snapLayerPosition, snapSelectionMove } from "./move";
export { snapLayerResize } from "./resize";

export function smartGuideTargets(page: ComicPage, selection: Layer[] = []): GuideTargets {
  return guideTargets(visibleLayerBounds(page, selection), page);
}

export function guideTargets(visible: { bounds: Bounds; layer: GuideItem }[], page?: ComicPage): GuideTargets {
  const inset = page ? pageMargin(page) : 0;
  const along = (axis: Axis) => {
    const sheet = page
      ? projectBounds({ x: 0, y: 0, width: page.width, height: page.height }, axis)
      : { start: -Infinity, end: Infinity, crossStart: -Infinity, crossEnd: Infinity };
    const layers = visible.map(({ bounds, layer }) => ({
      ...projectBounds(bounds, axis),
      id: layer.id,
      kind: layer.kind,
      geometry: layer,
    }));
    return { page: sheet, snapToPage: !!page, inset, layers, ...spacingTargets(layers, sheet) };
  };
  return { x: along("x"), y: along("y") };
}
