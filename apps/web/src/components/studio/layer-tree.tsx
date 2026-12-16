import { DndContext, useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import type { SortingStrategy } from "@dnd-kit/sortable";
import { useCallback, useMemo } from "react";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { useEventCallback } from "@/hooks/use-event-callback";
import { indexLayers } from "@/lib/comic/layer-index";
import type { LayerEntry } from "@/lib/comic/model";
import { cn } from "@/lib/utils";
import type { LayerChange } from "./agent/proposal-layers";
import { LayerGroupRow } from "./layer-group-row";
import { LayerRow } from "./layer-row";
import { layerIndent, layerListEndId } from "./layer-tree-rows";
import type { LayerPanel } from "./use-layer-panel";
import { useLayerTreeDrag } from "./use-layer-tree-drag";
import { useStudioIds } from "./studio-ids";

type Props = {
  editor: ComicEditor;
  layers: LayerEntry[];
  changes: ReadonlyMap<string, LayerChange>;
  readOnly: boolean;
  layerPanel: LayerPanel;
  onSelectionChange: (keepOpen: boolean) => void;
};

function LayerListEnd({ enabled }: { enabled: boolean }) {
  const { setNodeRef } = useDroppable({ id: layerListEndId, disabled: !enabled });
  return <li aria-hidden="true" ref={setNodeRef} className={cn("flex-1", enabled && "min-h-12")} />;
}

export function LayerTree({ editor, layers, changes, readOnly, layerPanel, onSelectionChange }: Props) {
  const ids = useStudioIds();
  const { collapsed, toggleGroup } = layerPanel;
  const tree = useMemo(
    () => layers === editor.layerIndex.entries ? editor.layerIndex : indexLayers(layers),
    [layers, editor.layerIndex],
  );
  const { viewport, rows, previewIndex, dragging, destination, dragProps } = useLayerTreeDrag(
    tree,
    layerPanel,
    readOnly ? undefined : editor.dropLayer,
  );

  const select = useEventCallback((id: string, toggle: boolean) => {
    editor.selectEntry(id, toggle);
    onSelectionChange(toggle);
  });
  const moveLayer = useEventCallback(editor.moveLayer);
  const layerActions = {
    updateLayer: useEventCallback(editor.updateLayer),
    duplicateLayer: useEventCallback(editor.duplicateLayer),
    removeLayer: useEventCallback(editor.removeLayer),
  };
  const groupActions = {
    onToggle: useEventCallback(toggleGroup),
    moveLayerOut: useEventCallback(editor.moveLayerOut),
    ungroup: useEventCallback(editor.ungroup),
  };
  const items = useMemo(() => [...rows.map(({ entry }) => entry.id), layerListEndId], [rows]);
  const strategy = useCallback<SortingStrategy>(
    (args) => previewIndex === undefined ? null : verticalListSortingStrategy({ ...args, overIndex: previewIndex }),
    [previewIndex],
  );

  return (
    <DndContext {...dragProps}>
      <SortableContext
        items={items}
        strategy={strategy}
        disabled={readOnly || rows.length < 2}
      >
        <ul
          ref={viewport.list}
          onScroll={(event) => viewport.setScrollTop(event.currentTarget.scrollTop)}
          onFocusCapture={(event) => viewport.setFocusId(event.target.closest("li")?.dataset.sortableId ?? null)}
          onBlurCapture={() => viewport.setFocusId(null)}
          aria-labelledby={ids.layers}
          tabIndex={0}
          className="studio-scroll-area flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto pb-2 [overflow-anchor:none] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring [&>li]:shrink-0"
        >
          {viewport.items.map((row, slot) => {
            if (typeof row === "number") {
              return <li key={`spacer-${slot}`} aria-hidden="true" style={{ height: `${row}rem` }} />;
            }
            const { entry, ancestors, index, count } = row;
            const change = changes.get(entry.id);
            const props = {
              index,
              count,
              listSize: rows.length,
              selected: editor.selectedEntryIds.has(entry.id),
              readOnly: readOnly || change === "new" || editor.protectedLayerIds.has(entry.id),
              change,
              indent: layerIndent(ancestors.length),
              onSelect: select,
              moveLayer,
            };
            return entry.kind === "group" ? (
              <LayerGroupRow
                key={entry.id}
                {...props}
                {...groupActions}
                nested={ancestors.length > 0}
                immovable={tree.immovable.has(entry.id)}
                group={entry}
                expanded={!collapsed.has(entry.id) && dragging?.id !== entry.id}
                dropInside={!destination?.sibling && destination?.parentId === entry.id}
              />
            ) : (
              <LayerRow
                key={entry.id}
                {...props}
                {...layerActions}
                item={entry}
                inheritedLock={tree.inheritedLocks.has(entry.id)}
              />
            );
          })}
          <LayerListEnd enabled={!!dragging} />
        </ul>
      </SortableContext>
    </DndContext>
  );
}
