import { DndContext, DragOverlay } from "@dnd-kit/core";
import { SortableContext } from "@dnd-kit/sortable";
import { Folder, GripVertical } from "lucide-react";
import type { MouseEvent } from "react";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { LayerGroupRow } from "./layer-group-row";
import { LayerRow } from "./layer-row";
import { layerIndent } from "./layer-tree-rows";
import type { LayerPanel } from "./use-layer-panel";
import { useLayerTreeDrag } from "./use-layer-tree-drag";

type Props = {
  editor: ComicEditor;
  layerPanel: LayerPanel;
  onSelectionChange: (keepOpen: boolean) => void;
};

export function LayerTree({ editor, layerPanel, onSelectionChange }: Props) {
  const { collapsed, toggleGroup } = layerPanel;
  const { list, rows, marker, dragging, destination, dragProps } = useLayerTreeDrag(
    editor,
    layerPanel,
  );

  function select(id: string, event: MouseEvent<HTMLButtonElement>) {
    editor.selectEntry(id, event.shiftKey);
    onSelectionChange(event.shiftKey);
  }

  return (
    <DndContext {...dragProps}>
      <SortableContext
        items={rows.map(({ entry }) => entry)}
        strategy={() => null}
        disabled={rows.length < 2}
      >
        <ul
          ref={list}
          aria-labelledby="layers-title"
          className="studio-scroll-area min-h-0 space-y-0.5 overflow-y-auto pb-2"
        >
          {rows.map(({ entry, ancestors, index, count }) => {
            const placement = {
              indent: layerIndent(ancestors.length),
              insertion: marker?.id === entry.id ? marker.insertion : undefined,
            };
            const props = {
              editor,
              index,
              count,
              ancestors,
              placement,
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
        </ul>
      </SortableContext>
      <DragOverlay dropAnimation={null} zIndex={40}>
        {dragging && (
          <div className="flex h-9 min-w-0 items-center gap-2 rounded-lg border border-primary/30 bg-accent px-2 text-xs font-medium text-primary shadow-md">
            {dragging.kind === "group" ? (
              <Folder aria-hidden="true" className="size-4 shrink-0" />
            ) : (
              <GripVertical aria-hidden="true" className="size-3.5 shrink-0" />
            )}
            <span className="truncate">{dragging.name}</span>
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}
