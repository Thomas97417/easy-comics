import { memo, useId, useMemo } from "react";
import { Check, Frame, LockKeyhole, X } from "lucide-react";
import { PopoverClose, PopoverTitle } from "@/components/ui/popover";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { layerLabels, type FrameLayer, type Layer } from "@/lib/comic/model";
import { panelLayerMoves } from "@/lib/comic/panels/selection";
import { cn } from "@/lib/utils";
import { ComicSurface } from "../comic-surface";
import { LayerThumbnail } from "../layer-thumbnail";
import { SortableList, SortableRow } from "../sortable-list";
import { IconButton } from "../studio-controls";
import { LayerActions } from "./layer-actions";

const Thumbnail = memo(function Thumbnail({ layer }: { layer: Layer }) {
  const sample = useMemo(() => {
    const size = Math.max(layer.width, layer.height, 1);
    return {
      id: layer.id,
      name: layer.name,
      width: size,
      height: size,
      background: "#ffffff",
      layers: [{ ...layer, x: (size - layer.width) / 2, y: (size - layer.height) / 2, hidden: false, rotation: 0 }],
    };
  }, [layer]);
  if (layer.kind === "image") return <LayerThumbnail layer={layer} className="size-8" />;
  return <ComicSurface page={sample} previewWidth={72} className="size-8 shrink-0 rounded-md border" />;
});

export type PanelMenuProps = {
  editor: ComicEditor;
  frame: FrameLayer;
  members: Layer[];
  onSelect: (id: string) => void;
  onPreview: (id?: string) => void;
};

export function PanelLayerList({
  editor,
  frame,
  members,
  onSelect,
  onPreview,
  manage,
}: PanelMenuProps & { manage?: { sorting: boolean; setSorting: (sorting: boolean) => void } }) {
  const title = useId();
  const canManage = !!manage;
  const active = editor.layer?.id ?? frame.id;
  const moves = useMemo(
    () => (canManage ? panelLayerMoves(members, editor.layerIndex, editor.protectedLayerIds) : undefined),
    [canManage, members, editor.layerIndex, editor.protectedLayerIds],
  );
  const sortable = !!moves?.size;
  return (
    <>
      <div className="flex items-center justify-between gap-2 px-1.5">
        <PopoverTitle id={title} className="text-xs font-semibold">
          {manage ? "Calques de la case" : "Sélectionner un élément"}
        </PopoverTitle>
        <PopoverClose render={<IconButton label="Fermer la liste" className="size-7" />}>
          <X />
        </PopoverClose>
      </div>
      {sortable && (
        <p className="px-1.5 pb-1 text-[11px] text-muted-foreground">
          Glissez un calque vers le haut pour le placer devant.
        </p>
      )}
      <SortableList
        labelledBy={title}
        items={members}
        disabled={!sortable}
        canMove={(id, targetId) => !!moves?.get(id)?.has(targetId)}
        onMove={editor.moveLayer}
        onDraggingChange={(next) => {
          manage?.setSorting(next);
          if (next) onPreview();
        }}
        className="studio-scroll-area min-h-0 overflow-y-auto overscroll-contain [overflow-anchor:none]"
      >
        {members.map((layer) => {
          const protectedLayer = editor.protectedLayerIds.has(layer.id);
          const locked = layer.locked || protectedLayer;
          const label = layer.kind === "text" && layer.sound ? "Onomatopée" : layerLabels[layer.kind];
          const description = "text" in layer && label === layer.name ? layer.text : label;
          const preview = () => {
            if (!manage?.sorting && !layer.hidden) onPreview(layer.id);
          };
          return (
            <SortableRow
              key={layer.id}
              id={layer.id}
              name={layer.name}
              disabled={sortable && !moves?.has(layer.id)}
              className={cn(
                "rounded-lg px-1 hover:bg-muted focus-within:bg-muted",
                active === layer.id && "bg-blue-500/10",
                "data-dragging:ring-brand",
              )}
            >
              <button
                type="button"
                onPointerEnter={preview}
                onPointerLeave={() => onPreview()}
                onFocus={preview}
                onBlur={() => onPreview()}
                className="flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-md p-1 text-left disabled:opacity-50"
                aria-pressed={active === layer.id}
                disabled={protectedLayer || layer.hidden}
                onClick={() => onSelect(layer.id)}
              >
                <Thumbnail layer={layer} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium" title={layer.name}>
                    {layer.name}
                  </span>
                  <span className="block truncate text-[10px] text-muted-foreground">
                    {description}
                    {layer.hidden ? " · Masqué" : locked ? " · Verrouillé" : ""}
                  </span>
                </span>
                {!manage && locked && <LockKeyhole className="size-3.5 text-muted-foreground" />}
                {active === layer.id && <Check className="size-3.5 text-blue-500" />}
              </button>
              {manage && <LayerActions editor={editor} layer={layer} />}
            </SortableRow>
          );
        })}
      </SortableList>
      <div className="border-t pt-1">
        <button
          type="button"
          onClick={() => onSelect(frame.id)}
          disabled={editor.protectedLayerIds.has(frame.id)}
          className="flex h-9 w-full items-center gap-2 rounded-md px-2 font-medium hover:bg-muted"
        >
          <Frame className="size-4 text-brand" /> Case entière
          {active === frame.id && <Check className="ml-auto size-3.5 text-brand" />}
        </button>
      </div>
    </>
  );
}
