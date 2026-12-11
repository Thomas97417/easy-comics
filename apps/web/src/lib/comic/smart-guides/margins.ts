import { equalSpacingGuide } from "./spacing";
import type { Measurement } from "./spacing";
import { anchorPosition, crossOverlap, guideEpsilon } from "./targets";
import type { Anchor, Axis, Projection, Reference } from "./targets";

export type MarginTarget = {
  anchor: Anchor;
  position: number;
  panel: Reference;
  opposite?: Reference;
};

export function containsProjection(panel: Projection, layer: Projection) {
  return (
    layer.start >= panel.start - guideEpsilon &&
    layer.end <= panel.end + guideEpsilon &&
    layer.crossStart >= panel.crossStart - guideEpsilon &&
    layer.crossEnd <= panel.crossEnd + guideEpsilon
  );
}

function area({ start, end, crossStart, crossEnd }: Projection) {
  return (end - start) * (crossEnd - crossStart);
}

export function enclosingPanel(moving: Projection, layers: Reference[]) {
  const movingArea = area(moving);
  let panel: Reference | undefined;
  let panelArea = Infinity;
  // Layers are flat, so the smallest panel that encloses the selection acts as its parent.
  for (const layer of layers) {
    if (layer.kind !== "panel" || !containsProjection(layer, moving)) continue;
    const size = area(layer);
    if (size > movingArea && size < panelArea) {
      panel = layer;
      panelArea = size;
    }
  }
  return panel;
}

export function marginTarget(
  moving: Projection,
  layers: Reference[],
  tolerance = guideEpsilon,
): MarginTarget | undefined {
  const panel = enclosingPanel(moving, layers);
  if (!panel) return;

  let first: Reference | undefined;
  let last: Reference | undefined;
  for (const layer of layers) {
    if (
      layer.id === panel.id ||
      !containsProjection(panel, layer) ||
      containsProjection(moving, layer) ||
      layer.crossEnd <= moving.crossStart ||
      layer.crossStart >= moving.crossEnd
    ) {
      continue;
    }
    if (layer.end <= moving.start + tolerance) {
      if (!first || layer.start < first.start) first = layer;
    } else if (layer.start >= moving.end - tolerance) {
      if (!last || layer.end > last.end) last = layer;
    } else {
      return;
    }
  }

  if (first && last) return;
  if (first) {
    const margin = first.start - panel.start;
    return { anchor: 1, position: panel.end - margin, panel, opposite: first };
  }
  if (last) {
    const margin = panel.end - last.end;
    return { anchor: 0, position: panel.start + margin, panel, opposite: last };
  }
  return { anchor: 0.5, position: anchorPosition(panel, 0.5), panel };
}

export function measureMargins(
  axis: Axis,
  target: MarginTarget,
  moving: Projection,
  layers: Reference[],
  page: Projection,
) {
  const match = marginTarget(moving, layers);
  if (match?.panel.id !== target.panel.id || match.anchor !== target.anchor) return;
  const gaps = marginMeasurements(match, moving, page);
  if (gaps) return equalSpacingGuide(axis, gaps, page);
}

export function marginMeasurements(
  { panel, opposite, anchor }: MarginTarget,
  moving: Projection,
  page: Projection,
): [Measurement, Measurement] | undefined {
  const first = anchor === 1 && opposite ? opposite : moving;
  const last = anchor === 0 && opposite ? opposite : moving;
  const cross = crossOverlap(first, last, page);
  if (!cross) return;
  const position = (cross.from + cross.to) / 2;
  return [
    { from: panel.start, to: first.start, position },
    { from: last.end, to: panel.end, position },
  ];
}
