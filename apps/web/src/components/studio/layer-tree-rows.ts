import type { LayerLocation } from "@/lib/comic/layer-stack";
import type { LayerDestination } from "@/lib/comic/layer-move";
import type { LayerEntry, LayerGroup } from "@/lib/comic/model";
import type { SortableRowPlacement } from "./sortable-list";

const indentWidth = 12;
export const layerListEndId = "layers-list-end";

export type LayerTreeRow = LayerLocation & { index: number; count: number };

export function visibleLayerRows(
  entries: LayerEntry[],
  collapsed: ReadonlySet<string>,
  draggingId: string | null,
  ancestors: LayerGroup[] = [],
): LayerTreeRow[] {
  return [...entries].reverse().flatMap((entry, index) => {
    const row = { entry, ancestors, index, count: entries.length };
    if (entry.kind !== "group" || collapsed.has(entry.id) || entry.id === draggingId) return [row];
    return [row, ...visibleLayerRows(entry.layers, collapsed, draggingId, [...ancestors, entry])];
  });
}

export function getLayerDestination(
  source: LayerTreeRow,
  target: LayerTreeRow,
  horizontalOffset: number,
  verticalFraction: number,
  keyboard: boolean,
): LayerDestination | undefined {
  const parentId = target.ancestors.at(-1)?.id ?? null;
  const sameParent = parentId === (source.ancestors.at(-1)?.id ?? null);
  if (keyboard) {
    if (source.entry.id === target.entry.id) return;
    return {
      parentId,
      sibling: { id: target.entry.id, side: source.index < target.index ? "below" : "above" },
    };
  }

  const levelsOut = Math.max(0, Math.floor(-horizontalOffset / indentWidth));
  const depth = Math.max(0, source.ancestors.length - levelsOut);
  const outer = levelsOut > 0 ? target.ancestors[depth] : undefined;
  if (outer) {
    return {
      parentId: target.ancestors[depth - 1]?.id ?? null,
      sibling: { id: outer.id, side: "below" },
    };
  }

  if (source.entry.id === target.entry.id) return;
  if (!levelsOut && isGroupCenter(target, verticalFraction)) {
    return { parentId: target.entry.id };
  }
  const below = sameParent ? source.index < target.index : verticalFraction >= 0.5;
  return {
    parentId,
    sibling: { id: target.entry.id, side: below ? "below" : "above" },
  };
}

export function isGroupCenter(row: LayerTreeRow, fraction: number) {
  return row.entry.kind === "group" && fraction >= 0.25 && fraction <= 0.75;
}

export function layerIndent(depth: number) {
  return Math.min(depth, 5) * indentWidth;
}

export function layerDropPreview(
  rows: LayerTreeRow[],
  draggingId: string | null,
  destination: LayerDestination | undefined,
) {
  if (!destination) return;
  const activeIndex = rows.findIndex(({ entry }) => entry.id === draggingId);
  const { sibling, parentId } = destination;
  const index = rows.findIndex(({ entry }) => entry.id === (sibling?.id ?? parentId));
  if (activeIndex < 0 || index < 0) return;

  const anchor = rows[index];
  let markerIndex = index;
  if (sibling?.side === "below") {
    for (let i = index + 1; i < rows.length; i++) {
      if (rows[i].ancestors.length <= anchor.ancestors.length) break;
      if (i !== activeIndex) markerIndex = i;
    }
  }
  const marker = rows[markerIndex];
  const slot = sibling?.side === "above" ? markerIndex : markerIndex + 1;
  // The sortable index is the position after removing the dragged row from its source.
  const overIndex = slot - (activeIndex < slot ? 1 : 0);
  if (!sibling) return { overIndex };

  const insertion: SortableRowPlacement["insertion"] = {
    side: sibling.side,
    offset: layerIndent(anchor.ancestors.length) - layerIndent(marker.ancestors.length),
  };
  return { overIndex, marker: { id: marker.entry.id, insertion } };
}
