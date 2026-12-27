import { CornerLeftUp, Layers } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { Geometry, LayerUpdate } from "@/lib/comic/model";
import { selectionEdits } from "@/lib/comic/selection-transform";
import { AppearanceFields } from "./appearance-fields";
import { BubbleFields } from "./bubbles/bubble-fields";
import { BubblePresetGallery } from "./bubbles/bubble-preset-gallery";
import { PanelControls } from "./creation/panel-controls";
import type { TextFieldDraft } from "./inspector-fields";
import { PageProperties } from "./page-properties";
import { ImageAdjustments } from "./properties/image-adjustments";
import { PropertiesHeader } from "./properties/properties-header";
import { InsertSpace } from "./sequence-controls";
import { TextAppearance } from "./text-appearance";
import { AlignmentFields, GeometryFields, TransformFields } from "./transform-fields";
import { useTransformNumber } from "./number-preview";

function SelectionFields({ editor, bounds }: { editor: ComicEditor; bounds: Geometry }) {
  const edits = (patch: LayerUpdate) => selectionEdits(editor.canvasLayers, bounds, patch);
  const onChange = (patch: LayerUpdate) => editor.updateLayers(edits(patch));
  const number = useTransformNumber(edits, onChange);
  return (
    <GeometryFields
      layer={{ ...bounds, locked: !editor.canTransformSelection }}
      keepAspect
      number={number}
      onChange={onChange}
    />
  );
}

type Props = {
  editor: ComicEditor;
  keepAspect: boolean;
  adjustingImage: boolean;
  textDraft?: TextFieldDraft;
  onToggleAspect: () => void;
  onEditImage: (id: string | null) => void;
  onImport: (id: string, inside?: boolean) => void;
};

export function PropertiesPanel({
  editor,
  keepAspect,
  adjustingImage,
  textDraft,
  onToggleAspect,
  onEditImage,
  onImport,
}: Props) {
  const { layer, group, page, selectedLayers, parentGroup, selectionFrame } = editor;
  const entry = group ?? layer;
  const onChange = (patch: LayerUpdate) => {
    if (layer) editor.updateLayer(layer.id, patch);
  };
  return (
    <div
      className="studio-scroll-area min-h-0 flex-1 overflow-y-auto @max-[17rem]/inspector:[&>section]:px-3"
      data-layer-id={entry?.id}
      key={entry?.id ?? page.id}
    >
      {parentGroup && (
        <Button
          className="mx-3 mt-2 max-w-[calc(100%-1.5rem)] cursor-pointer text-xs"
          size="sm"
          variant="ghost"
          onClick={() => editor.selectLayer(parentGroup.id)}
        >
          <CornerLeftUp /> <span className="truncate">Revenir à {parentGroup.name}</span>
        </Button>
      )}
      <PropertiesHeader editor={editor} />
      {entry && <PanelControls editor={editor} onImport={onImport} />}
      {group && selectionFrame && (
        <p className="px-4 pt-3 text-xs text-muted-foreground">
          Double-cliquez sur un élément pour le modifier, puis appuyez sur Échap pour revenir au groupe.
        </p>
      )}
      {layer && (
        <>
          {layer.kind === "image" && <ImageAdjustments layer={layer} onChange={onChange} />}
          {layer.kind === "bubble" && (
            <BubblePresetGallery layer={layer} onChange={onChange} onPreview={textDraft?.bubble.onChange} />
          )}
          {(layer.kind === "text" && !layer.sound || layer.kind === "bubble") && (
            <TextAppearance layer={layer} draft={textDraft} onChange={onChange} />
          )}
          {layer.kind === "bubble" && <BubbleFields layer={layer} onChange={onChange} />}
          <TransformFields
            layer={layer}
            keepAspect={keepAspect}
            onToggleAspect={onToggleAspect}
            onChange={onChange}
          />
          {editor.comic.webtoon && <InsertSpace editor={editor} />}
          <AppearanceFields
            layer={layer}
            adjustingImage={adjustingImage}
            onChange={onChange}
            onToggleImageAdjustment={() => onEditImage(adjustingImage ? null : layer.id)}
            onImport={() => onImport(layer.id)}
          />
          <AlignmentFields layer={layer} page={page} onChange={onChange} />
        </>
      )}
      {!entry && !!selectedLayers.length && editor.canClip && (
        <div className="space-y-3 p-4 text-xs text-muted-foreground">
          <Button variant="secondary" className="w-full rounded-lg" onClick={editor.clipSelection}>
            <Layers /> Réunir dans une case
          </Button>
          <p>La première case sélectionnée dans l’ordre de dessin, ou l’image du dessous, délimite les autres calques.</p>
        </div>
      )}
      {!entry && !selectedLayers.length && <PageProperties editor={editor} />}
      {selectionFrame && <SelectionFields editor={editor} bounds={selectionFrame} />}
    </div>
  );
}
