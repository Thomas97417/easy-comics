import { memo, useMemo } from "react";
import { ArrowDown, ArrowUp, Check, Eye, EyeOff, Frame, LockKeyhole, X } from "lucide-react";
import { PopoverClose, PopoverTitle } from "@/components/ui/popover";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { layerLabels, type FrameLayer, type Layer } from "@/lib/comic/model";
import { panelFrame } from "@/lib/comic/layer-stack";
import { cn } from "@/lib/utils";
import { ComicSurface } from "../comic-surface";
import { LayerLockButton } from "../layer-lock-button";
import { LayerThumbnail } from "../layer-thumbnail";
import { IconButton } from "../studio-controls";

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

function LayerActions({ editor, layer }: { editor: ComicEditor; layer: Layer }) {
  const { layerIndex, protectedLayerIds } = editor;
  const parent = layerIndex.byId.get(layer.id)?.ancestors.at(-1);
  if (!parent) return null;
  // Overflow artwork paints above the frame, so only swap within its plane.
  const peers = parent.layers.filter(
    (entry) =>
      !parent.panel ||
      (entry !== panelFrame(parent) && (entry.kind !== "group" && !!entry.overflow) === !!layer.overflow),
  );
  const index = peers.findIndex((entry) => entry.id === layer.id);
  const blocked = protectedLayerIds.has(layer.id);
  const locked = layer.locked || blocked;
  const Visibility = layer.hidden ? EyeOff : Eye;
  return (
    <>
      <IconButton
        label={`${layer.hidden ? "Afficher" : "Masquer"} · ${layer.name}`}
        disabled={locked}
        onClick={() => {
          editor.updateLayer(layer.id, { hidden: !layer.hidden });
          if (!layer.hidden && layer.id === editor.layer?.id && editor.frame) editor.selectLayer(editor.frame.id);
        }}
      >
        <Visibility />
      </IconButton>
      <LayerLockButton
        name={layer.name}
        locked={layer.locked}
        disabled={blocked}
        inherited={layerIndex.inheritedLocks.has(layer.id)}
        onToggle={() => editor.setEntriesLocked(new Set([layer.id]), !layer.locked)}
      />
      {([1, -1] as const).map((step) => {
        const neighbor = peers[index + step];
        const Arrow = step === 1 ? ArrowUp : ArrowDown;
        return (
          <IconButton
            key={step}
            label={`${step === 1 ? "Monter" : "Descendre"} · ${layer.name}`}
            disabled={locked || !neighbor || protectedLayerIds.has(neighbor.id)}
            onClick={() => neighbor && editor.moveLayer(layer.id, neighbor.id)}
          >
            <Arrow />
          </IconButton>
        );
      })}
    </>
  );
}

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
}: PanelMenuProps & { manage?: boolean }) {
  const active = editor.layer?.id ?? frame.id;
  return (
    <>
      <div className="flex items-center justify-between gap-2 px-1.5">
        <PopoverTitle className="text-xs font-semibold">
          {manage ? "Calques de la case" : "Sélectionner un élément"}
        </PopoverTitle>
        <PopoverClose render={<IconButton label="Fermer la liste" className="size-7" />}>
          <X />
        </PopoverClose>
      </div>
      <div className="studio-scroll-area min-h-0 overflow-y-auto overscroll-contain">
        {members.map((layer) => {
          const protectedLayer = editor.protectedLayerIds.has(layer.id);
          const locked = layer.locked || protectedLayer;
          const label = layer.kind === "text" && layer.sound ? "Onomatopée" : layerLabels[layer.kind];
          const description = "text" in layer && label === layer.name ? layer.text : label;
          const preview = () => onPreview(layer.hidden ? undefined : layer.id);
          return (
            <div
              key={layer.id}
              className={cn(
                "flex items-center rounded-lg px-1 hover:bg-muted focus-within:bg-muted",
                active === layer.id && "bg-blue-500/10",
                manage && "[&_button[data-slot=button]]:size-8",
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
            </div>
          );
        })}
      </div>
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
