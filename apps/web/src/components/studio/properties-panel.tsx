import { LockKeyhole, SlidersHorizontal, X } from "lucide-react";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { layerLabels } from "@/lib/comic/model";
import type { LayerUpdate } from "@/lib/comic/model";
import { cn } from "@/lib/utils";
import { AppearanceFields } from "./appearance-fields";
import { TextField } from "./inspector-fields";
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
  const { layer, page } = editor;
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
      <div className="min-h-0 flex-1 overflow-y-auto" key={layer?.id ?? page.id}>
        {layer ? (
          <>
            <div className="border-b px-4 pb-4">
              <div className="flex items-center gap-2 rounded-[10px] border bg-muted/65 px-2.5 py-2">
                <LayerThumbnail layer={layer} className="size-9" />
                <div className="min-w-0 flex-1">
                  <TextField
                    className="h-6 bg-transparent px-1.5 font-semibold"
                    label="Nom du calque"
                    value={layer.name}
                    onCommit={(name) => {
                      if (name.trim()) onChange({ name: name.trim() });
                    }}
                  />
                  <p className="pb-0.5 pl-1.5 text-[11px] leading-none text-muted-foreground">
                    {layerLabels[layer.kind]}
                  </p>
                </div>
                {layer.locked && (
                  <IconButton
                    label="Déverrouiller le calque"
                    onClick={() => onChange({ locked: false })}
                  >
                    <LockKeyhole />
                  </IconButton>
                )}
              </div>
            </div>
            {(layer.kind === "text" || layer.kind === "bubble") && (
              <TextAppearance layer={layer} onChange={onChange} />
            )}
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
        ) : (
          <PageProperties editor={editor} />
        )}
      </div>
    </aside>
  );
}
