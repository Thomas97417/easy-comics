import { ImagePlus, MessageSquare, Square, Type } from "lucide-react";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { LayerToolbar } from "./layer-toolbar";
import { LayerTree } from "./layer-tree";
import { SidebarSection } from "./sidebar-section";
import type { LayerPanel } from "./use-layer-panel";

type Props = {
  editor: ComicEditor;
  layerPanel: LayerPanel;
  onImport: () => void;
  onSelectionChange: (keepOpen: boolean) => void;
};

export function LayerListSection({ editor, layerPanel, onImport, onSelectionChange }: Props) {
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
          <DropdownMenuItem onClick={() => editor.addBubble()}>
            <MessageSquare /> Bulle
          </DropdownMenuItem>
          <DropdownMenuItem onClick={editor.addPanel}>
            <Square /> Case
          </DropdownMenuItem>
        </>
      }
    >
      <LayerToolbar actions={layerPanel.actions} selectedCount={editor.selectedLayers.length} />
      {editor.page.layers.length ? (
        <LayerTree
          key={editor.page.id}
          editor={editor}
          layerPanel={layerPanel}
          onSelectionChange={onSelectionChange}
        />
      ) : (
        <p className="px-1 pt-2 text-xs leading-relaxed text-muted-foreground">
          Ajoutez une image, un texte ou une case à cette page.
        </p>
      )}
    </SidebarSection>
  );
}
