import { ImagePlus, MessageSquare, Square, Type } from "lucide-react";
import { useState } from "react";
import type { MouseEvent } from "react";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { LayerEntry } from "@/lib/comic/model";
import { LayerGroupRow } from "./layer-group-row";
import { LayerRow } from "./layer-row";
import { LayerToolbar } from "./layer-toolbar";
import { SidebarSection } from "./sidebar-section";
import { SortableList } from "./sortable-list";

type Props = {
  editor: ComicEditor;
  onImport: () => void;
  onSelectionChange: (keepOpen: boolean) => void;
};

function layerIds(entry: LayerEntry) {
  return entry.kind === "group" ? entry.layers.map((layer) => layer.id) : [entry.id];
}

export function LayerListSection({ editor, onImport, onSelectionChange }: Props) {
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const entries = [...editor.page.layers].reverse();
  const groupIds = entries.filter((entry) => entry.kind === "group").map(({ id }) => id);

  function toggleGroup(id: string) {
    setCollapsed((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function select(entry: LayerEntry, event: MouseEvent<HTMLButtonElement>) {
    editor.selectLayers(layerIds(entry), entry.id, event.shiftKey);
    onSelectionChange(event.shiftKey);
  }

  function setGroupsExpanded(expanded: boolean) {
    setCollapsed((previous) => {
      const next = new Set(previous);
      for (const id of groupIds) {
        if (expanded) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  }

  return (
    <SidebarSection
      title="Calques"
      titleId="layers-title"
      addLabel="Ajouter un calque"
      addItems={
        <>
          <DropdownMenuItem onClick={onImport}>
            <ImagePlus /> Image
          </DropdownMenuItem>
          <DropdownMenuItem onClick={editor.addText}>
            <Type /> Texte
          </DropdownMenuItem>
          <DropdownMenuItem onClick={editor.addBubble}>
            <MessageSquare /> Bulle
          </DropdownMenuItem>
          <DropdownMenuItem onClick={editor.addPanel}>
            <Square /> Case
          </DropdownMenuItem>
        </>
      }
    >
      <LayerToolbar
        editor={editor}
        canExpandGroups={groupIds.some((id) => collapsed.has(id))}
        canCollapseGroups={groupIds.some((id) => !collapsed.has(id))}
        onSetGroupsExpanded={setGroupsExpanded}
      />
      {entries.length ? (
        <SortableList
          key={editor.page.id}
          labelledBy="layers-title"
          className="studio-scroll-area min-h-0 space-y-0.5 overflow-y-auto pb-2"
          items={entries}
          onMove={editor.moveLayer}
        >
          {entries.map((item, index) =>
            item.kind === "group" ? (
              <LayerGroupRow
                key={item.id}
                group={item}
                editor={editor}
                index={index}
                count={entries.length}
                expanded={!collapsed.has(item.id)}
                onToggle={() => toggleGroup(item.id)}
                onSelect={select}
              />
            ) : (
              <LayerRow
                key={item.id}
                item={item}
                editor={editor}
                index={index}
                count={entries.length}
                onSelect={(event) => select(item, event)}
              />
            ),
          )}
        </SortableList>
      ) : (
        <p className="px-1 pt-2 text-xs leading-relaxed text-muted-foreground">
          Ajoutez une image, un texte ou une case à cette page.
        </p>
      )}
    </SidebarSection>
  );
}
