import type { LayerIndex } from "@/lib/comic/layer-index";
import type { LayerLocation } from "@/lib/comic/layer-stack";
import type { LayerDestination } from "@/lib/comic/layer-move";
import type { LayerEntry } from "@/lib/comic/model";

const indentWidth = 12;
export const layerListEndId = "layers-list-end";

// In rem, matching gap-0.5 on the list and h-9 / h-11 on the row buttons.
export const rowGap = 0.125;
export type LayerTreeRow = LayerLocation & {
  index: number;
  count: number;
  position: number;
  subtreeEnd: number;
  top: number;
  height: number;
};

export function visibleLayerRows(
  tree: LayerIndex,
  collapsed: ReadonlySet<string>,
  draggingId: string | null,
) {
  const rows: LayerTreeRow[] = [];
  const byId = new Map<string, LayerTreeRow>();
  let top = 0;
  function visit(entries: LayerEntry[]) {
    const count = entries.length;
    for (let index = 0; index < count; index++) {
      const entry = entries[count - 1 - index];
      const height = entry.kind === "group" ? 2.75 : 2.25;
      const row = { ...tree.byId.get(entry.id)!, index, count, position: rows.length, subtreeEnd: 0, top, height };
      rows.push(row);
      byId.set(entry.id, row);
      top += height + rowGap;
      if (entry.kind === "group" && !collapsed.has(entry.id) && entry.id !== draggingId) visit(entry.layers);
      row.subtreeEnd = rows.length;
    }
  }
  visit(tree.entries);
  return { rows, byId, height: top };
}

export type LayerRows = ReturnType<typeof visibleLayerRows>;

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

export function layerPreviewIndex(
  { byId }: LayerRows,
  draggingId: string | null,
  destination: LayerDestination | undefined,
) {
  if (!destination) return;
  const activeIndex = draggingId ? byId.get(draggingId)?.position : undefined;
  const { sibling, parentId } = destination;
  const targetId = sibling?.id ?? parentId;
  const target = targetId !== null ? byId.get(targetId) : undefined;
  if (activeIndex === undefined || !target) return;

  const slot = !sibling ? target.position + 1 : sibling.side === "above" ? target.position : target.subtreeEnd;
  // The sortable index is the position after removing the dragged row from its source.
  return slot - (activeIndex < slot ? 1 : 0);
}
