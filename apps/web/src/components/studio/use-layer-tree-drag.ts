import { closestCenter, MeasuringStrategy, pointerWithin } from "@dnd-kit/core";
import type {
  CollisionDetection,
  DndContextProps,
  DragMoveEvent,
  KeyboardCoordinateGetter,
} from "@dnd-kit/core";
import { useMemo, useRef, useState } from "react";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { LayerIndex } from "@/lib/comic/layer-index";
import { canDropLayer } from "@/lib/comic/layer-move";
import type { LayerDestination } from "@/lib/comic/layer-move";
import {
  getLayerDestination,
  isGroupCenter,
  layerListEndId,
  layerPreviewIndex,
  visibleLayerRows,
} from "./layer-tree-rows";
import { screenReaderInstructions, useListSensors } from "./sortable-list";
import type { LayerPanel } from "./use-layer-panel";
import { useLayerWindow } from "./use-layer-window";
import { useStudioIds } from "./studio-ids";

function pointerFraction({ activatorEvent, active, over }: DragMoveEvent) {
  const { initial, translated } = active.rect.current;
  const y =
    activatorEvent instanceof MouseEvent
      ? activatorEvent.clientY
      : (activatorEvent as TouchEvent).touches?.[0]?.clientY;
  if (!over || !initial || !translated || y === undefined) return 0.5;
  return (y + translated.top - initial.top - over.rect.top) / over.rect.height;
}

export function useLayerTreeDrag(tree: LayerIndex, layerPanel: LayerPanel, dropLayer?: ComicEditor["dropLayer"]) {
  const ids = useStudioIds();
  const dropAnnouncement = useRef("");
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [destination, setDestination] = useState<LayerDestination>();
  const { collapsed, toggleGroup } = layerPanel;
  const activeDragId = dropLayer ? draggingId : null;
  const layout = useMemo(
    () => visibleLayerRows(tree, collapsed, activeDragId),
    [tree, collapsed, activeDragId],
  );
  const { rows, byId } = layout;
  const viewport = useLayerWindow(layout, activeDragId);
  const { list, rem } = viewport;
  const dragging = activeDragId ? byId.get(activeDragId)?.entry : undefined;
  const previewIndex = layerPreviewIndex(layout, activeDragId, destination);

  const keyboardCoordinates: KeyboardCoordinateGetter = (event, { context }) => {
    if (event.code !== "ArrowUp" && event.code !== "ArrowDown") return;
    event.preventDefault();
    const { active, over, collisionRect, droppableRects } = context;
    const current = byId.get(String(over?.id ?? active?.id));
    if (!current || !collisionRect) return;
    const siblings = current.ancestors.at(-1)?.layers ?? tree.entries;
    const index = current.count - 1 - current.index;
    const sibling = siblings[index + (event.code === "ArrowUp" ? 1 : -1)];
    const next = sibling && byId.get(sibling.id);
    if (!next || !list.current) return;
    // The next sibling may be beyond a large expanded group and not mounted yet.
    const bounds = droppableRects.get(next.entry.id);
    const center = bounds ? bounds.top + bounds.height / 2 :
      list.current.getBoundingClientRect().top - list.current.scrollTop + (next.top + next.height / 2) * rem;
    return { x: collisionRect.left, y: center - collisionRect.height / 2 };
  };
  // Complete jumps to unmounted siblings before the next arrow or cancel event.
  const sensors = useListSensors(keyboardCoordinates, "instant");

  const collisions: CollisionDetection = (args) => {
    const pointer = args.pointerCoordinates;
    const bounds = list.current?.getBoundingClientRect();
    const sidebar = list.current?.closest("aside")?.getBoundingClientRect();
    if (
      pointer &&
      bounds &&
      (pointer.x < (sidebar?.left ?? bounds.left) ||
        pointer.x > (sidebar?.right ?? bounds.right) ||
        pointer.y < bounds.top ||
        pointer.y > bounds.bottom)
    )
      return [];

    const end = args.droppableRects.get(layerListEndId);
    if (
      pointer &&
      end &&
      pointer.y >= end.top &&
      args.droppableContainers.some(({ id }) => id === layerListEndId)
    ) {
      return [{ id: layerListEndId }];
    }

    const parent = byId.get(String(args.active.id))?.ancestors.at(-1);
    const rows = args.droppableContainers.filter(({ id }) => byId.has(String(id)));
    const siblings = rows.filter(({ id }) => byId.get(String(id))?.ancestors.at(-1) === parent);
    if (!pointer) return closestCenter({ ...args, droppableContainers: siblings });

    const hits = pointerWithin({ ...args, droppableContainers: rows });
    const hit = hits[0];
    const row = hit && byId.get(String(hit.id));
    const rect = hit && args.droppableRects.get(hit.id);
    if (!row || !rect) return closestCenter({ ...args, droppableContainers: rows });
    if (
      row.ancestors.at(-1) !== parent ||
      isGroupCenter(row, (pointer.y - rect.top) / rect.height)
    ) {
      return hits;
    }
    return closestCenter({ ...args, droppableContainers: siblings });
  };

  function getDestination(event: DragMoveEvent) {
    const source = byId.get(String(event.active.id));
    if (!source) return;
    if (event.over?.id === layerListEndId) {
      const last = tree.entries[0];
      if (!last) return;
      const end: LayerDestination = { parentId: null, sibling: { id: last.id, side: "below" } };
      return canDropLayer(tree, source.entry.id, end) ? end : undefined;
    }

    const target = byId.get(String(event.over?.id));
    if (!target) return;
    const next = getLayerDestination(
      source,
      target,
      event.delta.x,
      pointerFraction(event),
      event.activatorEvent instanceof KeyboardEvent,
    );
    return next && canDropLayer(tree, source.entry.id, next) ? next : undefined;
  }

  function describeDestination(next: LayerDestination | undefined) {
    if (!next) return "Déplacement annulé.";
    return next.sibling
      ? `${next.sibling.side === "above" ? "Au-dessus" : "En dessous"} de ${byId.get(next.sibling.id)?.entry.name}.`
      : `Dans ${byId.get(next.parentId ?? "")?.entry.name}.`;
  }

  function updateDestination(event: DragMoveEvent) {
    const next = getDestination(event);
    setDestination((current) =>
      current?.parentId === next?.parentId &&
      current?.sibling?.id === next?.sibling?.id &&
      current?.sibling?.side === next?.sibling?.side ? current : next,
    );
  }

  function clearDrag() {
    setDraggingId(null);
    setDestination(undefined);
  }

  const dragProps: DndContextProps = {
    id: `${ids.layers}-sort`,
    sensors,
    measuring: { droppable: { strategy: MeasuringStrategy.WhileDragging } },
    collisionDetection: collisions,
    autoScroll: { canScroll: (element) => element === list.current },
    accessibility: {
      screenReaderInstructions,
      announcements: {
        onDragStart: ({ active }) => `Déplacement de ${byId.get(String(active.id))?.entry.name}.`,
        onDragOver: ({ over }) => {
          if (over?.id === layerListEndId) return "À la fin de la liste des calques.";
          const target = byId.get(String(over?.id));
          return target ? `Sur ${target.entry.name}.` : "Hors de la liste des calques.";
        },
        onDragEnd: () => dropAnnouncement.current,
        onDragCancel: () => "Déplacement annulé.",
      },
    },
    onDragStart: ({ active }) => setDraggingId(String(active.id)),
    onDragMove: updateDestination,
    onDragOver: updateDestination,
    onDragCancel: clearDrag,
    onDragEnd: (event) => {
      const next = dropLayer ? getDestination(event) : undefined;
      dropAnnouncement.current = describeDestination(next);
      if (dropLayer && next) {
        dropLayer(String(event.active.id), next);
        if (!next.sibling && next.parentId && collapsed.has(next.parentId)) {
          toggleGroup(next.parentId);
        }
      }
      clearDrag();
    },
  };
  return { viewport, rows, previewIndex, dragging, destination: dropLayer ? destination : undefined, dragProps };
}
