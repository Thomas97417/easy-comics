import { DndContext, useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import type { SortingStrategy } from "@dnd-kit/sortable";
import type { MouseEvent } from "react";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { LayerEntry } from "@/lib/comic/model";
import { cn } from "@/lib/utils";
import type { LayerChange } from "./agent/proposal-layers";
import { LayerGroupRow } from "./layer-group-row";
import { LayerRow } from "./layer-row";
import { layerIndent, layerListEndId } from "./layer-tree-rows";
import type { LayerPanel } from "./use-layer-panel";
import { useLayerTreeDrag } from "./use-layer-tree-drag";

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
  const { collapsed, toggleGroup } = layerPanel;
  const { list, rows, previewIndex, dragging, destination, dragProps } = useLayerTreeDrag(
    layers,
    layerPanel,
    readOnly ? undefined : editor.dropLayer,
  );

  function select(id: string, event: MouseEvent<HTMLButtonElement>) {
    editor.selectEntry(id, event.shiftKey);
    onSelectionChange(event.shiftKey);
  }

  const strategy: SortingStrategy = (args) =>
    previewIndex === undefined
      ? null
      : verticalListSortingStrategy({ ...args, overIndex: previewIndex });

  return (
    <DndContext {...dragProps}>
      <SortableContext
        items={[...rows.map(({ entry }) => entry.id), layerListEndId]}
        strategy={strategy}
        disabled={readOnly || rows.length < 2}
      >
        <ul
          ref={list}
          aria-labelledby="layers-title"
          tabIndex={0}
          className="studio-scroll-area flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto pb-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring [&>li]:shrink-0"
        >
          {rows.map(({ entry, ancestors, index, count }) => {
            const change = changes.get(entry.id);
            const props = {
              editor,
              index,
              count,
              ancestors,
              readOnly: readOnly || change === "new" || editor.protectedLayerIds.has(entry.id),
              change,
              indent: layerIndent(ancestors.length),
              onSelect: (event: MouseEvent<HTMLButtonElement>) => select(entry.id, event),
            };
            return entry.kind === "group" ? (
              <LayerGroupRow
                key={entry.id}
                {...props}
                group={entry}
                expanded={!collapsed.has(entry.id) && dragging?.id !== entry.id}
                dropInside={!destination?.sibling && destination?.parentId === entry.id}
                onToggle={() => toggleGroup(entry.id)}
              />
            ) : (
              <LayerRow key={entry.id} {...props} item={entry} />
            );
          })}
          <LayerListEnd enabled={!!dragging} />
        </ul>
      </SortableContext>
    </DndContext>
  );
}
