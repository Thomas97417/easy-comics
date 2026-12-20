import { Button } from "@/components/ui/button";
import { PanelControls } from "./creation/panel-controls";
import { CornerLeftUp, Folder, Layers } from "lucide-react";
import { CompactCount } from "@/components/compact-count";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { layerLocation } from "@/lib/comic/layer-stack";
import { layerLabels } from "@/lib/comic/model";
import type { Geometry, LayerUpdate } from "@/lib/comic/model";
import { selectionEdits } from "@/lib/comic/selection-transform";
import { AppearanceFields } from "./appearance-fields";
import { BubbleFields } from "./bubbles/bubble-fields";
import { BubblePresetGallery } from "./bubbles/bubble-preset-gallery";
import { TextField, type TextFieldDraft } from "./inspector-fields";
import { LayerLockButton } from "./layer-lock-button";
import { LayerThumbnail } from "./layer-thumbnail";
import { InsertSpace } from "./sequence-controls";
import { PageProperties } from "./page-properties";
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
  const inherited =
    entry && layerLocation(page.layers, entry.id)?.ancestors.some((ancestor) => ancestor.locked);
  const onChange = (patch: LayerUpdate) => {
    if (layer) editor.updateLayer(layer.id, patch);
  };
  return (
    <div
      className="studio-scroll-area min-h-0 flex-1 overflow-y-auto pt-3"
      data-layer-id={entry?.id}
      key={group?.id ?? layer?.id ?? page.id}
    >
      {parentGroup && (
        <Button
          className="mx-3 mb-2 max-w-[calc(100%-1.5rem)] cursor-pointer text-xs"
          size="sm"
          variant="ghost"
          onClick={() => editor.selectLayer(parentGroup.id)}
        >
          <CornerLeftUp /> <span className="truncate">Revenir à {parentGroup.name}</span>
        </Button>
      )}
      {group ? (
        <>
          <div className="mx-4 flex items-center gap-2 rounded-[10px] border bg-muted/65 p-2.5">
            <Folder className="size-5 shrink-0 text-primary" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <TextField
                className="h-6 bg-transparent px-1.5 font-semibold"
                label="Nom du groupe"
                value={group.name}
                editable={!group.locked && !inherited}
                onCommit={(name) => editor.renameGroup(group.id, name)}
              />
              <p className="pl-1.5 text-[11px] text-muted-foreground">
                <CompactCount count={selectedLayers.length} /> {selectedLayers.length === 1 ? "calque" : "calques"}
              </p>
            </div>
            <LayerLockButton
              name={group.name}
              locked={group.locked || !!inherited}
              inherited={inherited}
              onToggle={() => editor.setEntriesLocked(new Set([group.id]), !group.locked)}
            />
          </div>
          <PanelControls editor={editor} onImport={onImport} />
          {selectionFrame && (
            <p className="px-4 pt-3 text-xs text-muted-foreground">
              Double-cliquez sur un élément pour le modifier, puis appuyez sur Échap pour revenir au groupe.
            </p>
          )}
        </>
      ) : layer ? (
        <>
          <div className="border-b px-4 pb-4">
            <div className="flex items-center gap-2 rounded-[10px] border bg-muted/65 px-2.5 py-2">
              <LayerThumbnail layer={layer} className="size-9" />
              <div className="min-w-0 flex-1">
                <TextField
                  className="h-6 bg-transparent px-1.5 font-semibold"
                  label="Nom du calque"
                  value={layer.name}
                  editable={!layer.locked}
                  onCommit={(name) => {
                    if (name.trim()) onChange({ name: name.trim() });
                  }}
                />
                <p className="pb-0.5 pl-1.5 text-[11px] leading-none text-muted-foreground">
                  {layer.kind === "text" && layer.sound ? "Onomatopée" : layerLabels[layer.kind]}
                </p>
              </div>
              <LayerLockButton
                name={layer.name}
                locked={layer.locked}
                inherited={inherited}
                onToggle={() => editor.setEntriesLocked(new Set([layer.id]), !layer.locked)}
              />
            </div>
          </div>
          <PanelControls editor={editor} onImport={onImport} />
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
      ) : selectedLayers.length ? (
        <div className="space-y-3 px-4 pb-4 text-xs text-muted-foreground">
          <p><CompactCount count={selectedLayers.length} /> calques sélectionnés</p>
          {editor.canClip && <>
            <Button variant="secondary" className="w-full rounded-lg" onClick={editor.clipSelection}>
              <Layers /> Réunir dans une case
            </Button>
            <p>La première case sélectionnée dans l’ordre de dessin, ou l’image du dessous, délimite les autres calques.</p>
          </>}
        </div>
      ) : (
        <PageProperties editor={editor} />
      )}
      {selectionFrame && <SelectionFields editor={editor} bounds={selectionFrame} />}
    </div>
  );
}
