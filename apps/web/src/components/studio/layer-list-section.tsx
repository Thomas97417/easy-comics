import { useContext } from "react";
import { CreationContext } from "./creation/creation-dialog";
import { Zap, Sparkles, Pentagon, ImagePlus, MessageSquare, Square, Type } from "lucide-react";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { ComicPage } from "@/lib/comic/model";
import type { LayerChange } from "./agent/proposal-layers";
import { LayerToolbar } from "./layer-toolbar";
import { LayerTree } from "./layer-tree";
import { SidebarSection } from "./sidebar-section";
import type { LayerPanel } from "./use-layer-panel";
import { useStudioIds } from "./studio-ids";

type Props = {
  editor: ComicEditor;
  page: ComicPage;
  changes: ReadonlyMap<string, LayerChange>;
  readOnly: boolean;
  layerPanel: LayerPanel;
  onImport: () => void;
  onSelectionChange: (keepOpen: boolean) => void;
};

export function LayerListSection({ editor, page, changes, readOnly, layerPanel, onImport, onSelectionChange }: Props) {
  const ids = useStudioIds();
  const create = useContext(CreationContext);
  return (
    <SidebarSection
      title="Calques"
      titleId={ids.layers}
      addLabel="Ajouter un calque"
      addDisabled={readOnly}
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
          <DropdownMenuItem onClick={() => create("newShape")}>
            <Pentagon /> Case personnalisée
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => create("sound")}>
            <Zap /> Onomatopée
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => create("effect")}>
            <Sparkles /> Effets et trames
          </DropdownMenuItem>
        </>
      }
    >
      <LayerToolbar actions={layerPanel.actions} selectedCount={editor.selectedLayers.length} readOnly={readOnly} />
      {page.layers.length ? (
        <LayerTree
          key={page.id}
          editor={editor}
          layers={page.layers}
          changes={changes}
          readOnly={readOnly}
          layerPanel={layerPanel}
          onSelectionChange={onSelectionChange}
        />
      ) : (
        <p className="px-1 pt-2 text-xs leading-relaxed text-muted-foreground">
          {readOnly ? "Cette page ne contient aucun calque." : "Ajoutez une image, un texte ou une case à cette page."}
        </p>
      )}
    </SidebarSection>
  );
}
