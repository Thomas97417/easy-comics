import { Layers } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { LayerUpdate } from "@/lib/comic/model";
import { AppearanceFields } from "./appearance-fields";
import { BubbleFields } from "./bubbles/bubble-fields";
import { BubblePresetGallery } from "./bubbles/bubble-preset-gallery";
import { PanelControls } from "./creation/panel-controls";
import type { TextFieldDraft } from "./inspector-fields";
import { PageProperties } from "./page-properties";
import { PropertiesHeader } from "./properties/properties-header";
import { InsertSpace } from "./sequence-controls";
import { TextAppearance } from "./text-appearance";
import { AlignmentFields, TransformFields } from "./transform-fields";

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
  const { layer, group, page, selectedLayers } = editor;
  const entry = group ?? layer;
  const onChange = (patch: LayerUpdate) => {
    if (layer) editor.updateLayer(layer.id, patch);
  };
  return (
    <div
      className="studio-scroll-area min-h-0 flex-1 overflow-y-auto"
      data-layer-id={entry?.id}
      key={entry?.id ?? page.id}
    >
      <PropertiesHeader editor={editor} />
      {entry && <PanelControls editor={editor} onImport={onImport} />}
      {layer && (
        <>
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
    </div>
  );
}
