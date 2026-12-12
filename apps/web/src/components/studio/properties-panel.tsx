import { Folder, SlidersHorizontal, X } from "lucide-react";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { layerLocation } from "@/lib/comic/layer-stack";
import { layerLabels } from "@/lib/comic/model";
import type { LayerUpdate } from "@/lib/comic/model";
import { cn } from "@/lib/utils";
import { AppearanceFields } from "./appearance-fields";
import { BubbleFields } from "./bubbles/bubble-fields";
import { BubblePresetGallery } from "./bubbles/bubble-preset-gallery";
import { TextField } from "./inspector-fields";
import { LayerLockButton } from "./layer-lock-button";
import { LayerThumbnail } from "./layer-thumbnail";
import { PageProperties } from "./page-properties";
import { IconButton } from "./studio-controls";
import { TextAppearance } from "./text-appearance";
import { AlignmentFields, TransformFields } from "./transform-fields";

type Props = {
  editor: ComicEditor;
  keepAspect: boolean;
  adjustingImage: boolean;
  onToggleAspect: () => void;
  onEditImage: (id: string | null) => void;
  onImport: (id: string) => void;
  open: boolean;
  onClose: () => void;
};

export function PropertiesPanel({
  editor,
  keepAspect,
  adjustingImage,
  onToggleAspect,
  onEditImage,
  onImport,
  open,
  onClose,
}: Props) {
  const { layer, group, page, selectedLayers } = editor;
  const entry = group ?? layer;
  const inherited = entry && layerLocation(page.layers, entry.id)?.ancestors.some((ancestor) => ancestor.locked);
  const onChange = (patch: LayerUpdate) => {
    if (layer) editor.updateLayer(layer.id, patch);
  };
  return (
    <aside
      id="studio-properties"
      aria-label="Propriétés de la sélection"
      className={cn(
        "absolute inset-y-0 right-0 z-30 min-h-0 w-68 flex-col border-l bg-background shadow-lg lg:static lg:z-auto lg:flex lg:w-auto lg:shadow-none",
        open ? "flex" : "hidden",
      )}
    >
      <div className="flex h-[54px] shrink-0 items-center justify-between px-4">
        <h2 className="text-[13px] font-semibold">Propriétés</h2>
        <SlidersHorizontal className="hidden size-4 text-muted-foreground lg:block" />
        <IconButton label="Fermer les propriétés" className="lg:hidden" onClick={onClose}>
          <X />
        </IconButton>
      </div>
      <div className="studio-scroll-area min-h-0 flex-1 overflow-y-auto" key={group?.id ?? layer?.id ?? page.id}>
        {group ? (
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
                {selectedLayers.length} {selectedLayers.length === 1 ? "calque" : "calques"}
              </p>
            </div>
            <LayerLockButton
              name={group.name}
              locked={group.locked || !!inherited}
              inherited={inherited}
              onToggle={() => editor.setEntriesLocked(new Set([group.id]), !group.locked)}
            />
          </div>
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
                    {layerLabels[layer.kind]}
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
            {layer.kind === "bubble" && <BubblePresetGallery layer={layer} onChange={onChange} />}
            {(layer.kind === "text" || layer.kind === "bubble") && (
              <TextAppearance layer={layer} onChange={onChange} />
            )}
            {layer.kind === "bubble" && <BubbleFields layer={layer} onChange={onChange} />}
            <TransformFields
              layer={layer}
              keepAspect={keepAspect}
              onToggleAspect={onToggleAspect}
              onChange={onChange}
            />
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
          <p className="px-4 pb-4 text-xs text-muted-foreground">
            {selectedLayers.length} calques sélectionnés
          </p>
        ) : (
          <PageProperties editor={editor} />
        )}
      </div>
    </aside>
  );
}
