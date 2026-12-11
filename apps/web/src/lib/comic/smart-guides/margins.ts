import { equalSpacingGuide } from "./spacing";
import { anchorPosition, guideEpsilon } from "./targets";
import type { Anchor, Axis, Projection, Reference } from "./targets";

export type MarginTarget = {
  anchor: Anchor;
  position: number;
  panel: Reference;
  opposite?: Reference;
};

function contains(panel: Projection, layer: Projection) {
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

export function marginTarget(
  moving: Projection,
  layers: Reference[],
  layerId: string,
  tolerance = guideEpsilon,
): MarginTarget | undefined {
  const movingArea = area(moving);
  let panel: Reference | undefined;
  let panelArea = Infinity;
  // Layers are flat, so the smallest panel that encloses the selection acts as its parent.
  for (const layer of layers) {
    if (layer.kind !== "panel" || layer.id === layerId || !contains(layer, moving)) continue;
    const size = area(layer);
    if (size > movingArea && size < panelArea) {
      panel = layer;
      panelArea = size;
    }
  }
  if (!panel) return;

  let first: Reference | undefined;
  let last: Reference | undefined;
  for (const layer of layers) {
    if (
      layer.id === layerId ||
      layer.id === panel.id ||
      !contains(panel, layer) ||
      contains(moving, layer) ||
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
  layerId: string,
) {
  const match = marginTarget(moving, layers, layerId);
  if (match?.panel.id !== target.panel.id || match.anchor !== target.anchor) return;

  const { panel, opposite, anchor } = match;
  const first = anchor === 1 && opposite ? opposite : moving;
  const last = anchor === 0 && opposite ? opposite : moving;
  const crossStart = Math.max(first.crossStart, last.crossStart, page.crossStart);
  const crossEnd = Math.min(first.crossEnd, last.crossEnd, page.crossEnd);
  if (crossEnd <= crossStart) return;

  return equalSpacingGuide(
    axis,
    (crossStart + crossEnd) / 2,
    [{ from: panel.start, to: first.start }, { from: last.end, to: panel.end }],
    page,
  );
}
