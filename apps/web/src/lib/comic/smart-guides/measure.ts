import { rotatedBounds } from "../geometry";
import type { Layer } from "../model";
import { excludeLayers } from "./candidates";
import type { GuideTargets } from "./candidates";
import { containsProjection, enclosingPanel, marginMeasurements, marginTarget } from "./margins";
import { selectionGeometry } from "./selection";
import { visibleMeasurement } from "./spacing";
import type { Measurement, SpacingGuide } from "./spacing";
import { axes, crossOverlap, nearestNeighbors, projectBounds } from "./targets";
import type { Projection } from "./targets";

function neighborMeasurements(moving: Projection, { page, layers, inset }: GuideTargets["x"]) {
  const panel = enclosingPanel(moving, layers);
  const nearby = panel
    ? layers.filter((layer) => layer !== panel && containsProjection(panel, layer))
    : layers;
  const { before, after } = nearestNeighbors(moving, nearby);
  const insideMargin = moving.start >= page.start + inset && moving.end <= page.end - inset;
  const start = panel?.start ?? (insideMargin ? page.start + inset : page.start);
  const end = panel?.end ?? (insideMargin ? page.end - inset : page.end);

  const gaps: Measurement[] = [];
  const leftCross = crossOverlap(moving, before ?? panel ?? page, page);
  if (leftCross)
    gaps.push({ from: before?.end ?? start, to: moving.start, position: (leftCross.from + leftCross.to) / 2 });
  const rightCross = crossOverlap(moving, after ?? panel ?? page, page);
  if (rightCross)
    gaps.push({ from: moving.end, to: after?.start ?? end, position: (rightCross.from + rightCross.to) / 2 });
  return gaps;
}

export function measureSelection(selection: Layer[], scene: GuideTargets): SpacingGuide[] {
  const geometry = selectionGeometry(selection);
  if (!geometry) return [];
  const targets = excludeLayers(scene, new Set(selection.map(({ id }) => id)));
  const bounds = rotatedBounds(geometry);
  const guides: SpacingGuide[] = [];

  for (const axis of axes) {
    const moving = projectBounds(bounds, axis);
    const { layers, page } = targets[axis];
    const margin = marginTarget(moving, layers);
    const outer = margin && marginMeasurements(margin, moving, page);
    const gaps = (outer ?? neighborMeasurements(moving, targets[axis]))
      .filter((gap) => visibleMeasurement(gap, page));
    if (gaps.length) guides.push({ kind: "spacing", axis, gaps });
  }
  return guides;
}
